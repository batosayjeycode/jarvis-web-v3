// User tab state (ADR-014 / ADR-015): Search loads the first chunk of matching users and their count; a page
// beyond what is loaded loads the chunks it needs; a sort asks the API for the first chunk in that order
// (one request), or runs in memory once every user is loaded. Read only.

import { computed, type ComputedRef, type Ref } from 'vue';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import type { ExportPlan } from '@/platform/export';
import { ProgressiveDataset, useProgressiveTable, type ProgressiveTable } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { USERS_ENDPOINT, USERS_KEY, usersSource } from '../api/permission';
import { sameValues, type FilterValues } from '../model/filters';
import { sortValue, USER_FILTERS, type UserRow } from '../model/rows';
import { useTabFilters } from './useTabFilters';

export interface AppliedUsers {
  values: FilterValues;
  filter: string;
}

export interface UsersTab {
  canEdit: ComputedRef<boolean>;
  canExport: ComputedRef<boolean>;
  timeZone: ComputedRef<string>;
  values: Ref<FilterValues>;
  search: SearchQuery<AppliedUsers, ProgressiveDataset<UserRow>>;
  table: ProgressiveTable<UserRow>;
  filtersChanged: ComputedRef<boolean>;
  submit: () => Promise<void>;
  reset: () => Promise<void>;
  notify: (message: string) => void;
  exportPlan: ComputedRef<ExportPlan | null>;
}

export function useUsersTab(): UsersTab {
  const session = useSessionStore();
  const can = (action: string): boolean => hasAccess(session.state.session, USERS_KEY, action);
  const filters = useTabFilters(USER_FILTERS, '');

  const search = useSearchQuery<AppliedUsers, ProgressiveDataset<UserRow>>({
    key: (a) => ['general-config', 'users', filters.country.value, a.filter],
    fetch: async (a, signal) => {
      const dataset = await ProgressiveDataset.open(
        usersSource(session.http(), a.filter),
        session.loadingStrategy().chunkSize,
        null,
        signal,
      );
      signal.addEventListener(
        'abort',
        () => {
          dataset.dispose();
        },
        { once: true },
      );
      return dataset;
    },
    // Results for another country are not shown; the tab returns to its initial state.
    scope: () => [filters.country.value],
  });
  const table = useProgressiveTable<UserRow>(search.data, { valueFor: sortValue });

  const filtersChanged = computed(() => {
    const a = search.applied.value;
    return a !== null && !sameValues(a.values, filters.values.value);
  });

  let submitting = false;
  async function submit(): Promise<void> {
    if (submitting || search.isLoading.value) return;
    submitting = true;
    try {
      const applied = await filters.apply();
      if (applied) await search.submit(applied);
    } finally {
      submitting = false;
    }
  }

  async function reset(): Promise<void> {
    search.clear();
    table.resetView();
    await filters.clear();
  }

  // Legacy onDownloadCsv: the global CSV dialog with GET /users and the searched filter (background worker
  // general-config-users). The CSV button needs `read` (legacy showDownloadCsv).
  const exportPlan = computed<ExportPlan | null>(() => {
    const a = search.applied.value;
    if (!a) return null;
    return {
      fileName: 'Users',
      roleKey: USERS_KEY,
      action: 'read',
      formats: ['csv'],
      server: { request: () => ({ url: USERS_ENDPOINT, params: { filter: a.filter } }) },
    };
  });

  return {
    canEdit: computed(() => can('update')),
    canExport: computed(() => can('read')),
    timeZone: filters.timeZone,
    values: filters.values,
    search,
    table,
    filtersChanged,
    submit,
    reset,
    notify: (message) => {
      session.toastError(message);
    },
    exportPlan,
  };
}
