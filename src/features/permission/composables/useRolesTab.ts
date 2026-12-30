// User Role tab state (ADR-014 / ADR-015): Search loads every matching role (in chunks); sort and paging run
// in memory. Copy As and Delete change the list in place (the new role is added, the deleted one removed)
// with no new request, as the Config Permission save does.

import { computed, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import type { ExportPlan } from '@/platform/export';
import { useClientDataset, type ClientDataset } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { copyRole, deleteRole, fetchRoles, ROLES_ENDPOINT, ROLES_KEY } from '../api/permission';
import { sameValues, type FilterValues } from '../model/filters';
import { ROLE_FILTERS, sortValue, type RoleListRow } from '../model/rows';
import { useTabFilters } from './useTabFilters';

export interface AppliedRoles {
  values: FilterValues;
  filter: string;
}

export interface RolesTab {
  canEdit: ComputedRef<boolean>;
  canPermission: ComputedRef<boolean>;
  canCopy: ComputedRef<boolean>;
  canDelete: ComputedRef<boolean>;
  canExport: ComputedRef<boolean>;
  timeZone: ComputedRef<string>;
  values: Ref<FilterValues>;
  search: SearchQuery<AppliedRoles, RoleListRow[]>;
  /** Loaded roles with this tab's copies and deletions applied. */
  rows: ComputedRef<RoleListRow[]>;
  table: ClientDataset<RoleListRow>;
  filtersChanged: ComputedRef<boolean>;
  /** The role being copied or deleted (its button shows the spinner). */
  busyId: Ref<string | null>;
  submit: () => Promise<void>;
  reset: () => Promise<void>;
  /** Resolves true when copied. */
  copy: (role: RoleListRow, name: string) => Promise<boolean>;
  remove: (role: RoleListRow) => Promise<void>;
  notify: (message: string) => void;
  exportPlan: ComputedRef<ExportPlan | null>;
}

export function useRolesTab(): RolesTab {
  const session = useSessionStore();
  const can = (action: string): boolean => hasAccess(session.state.session, ROLES_KEY, action);
  const filters = useTabFilters(ROLE_FILTERS, 'user-role');

  const search = useSearchQuery<AppliedRoles, RoleListRow[]>({
    key: (a) => ['general-config', 'user-roles', 'list', filters.country.value, a.filter],
    fetch: (a, signal) => fetchRoles(session.http(), a.filter, signal),
    scope: () => [filters.country.value],
  });

  // This tab's changes since the search: copies first (legacy lists new roles at the top), deletions hidden.
  const added = shallowRef<RoleListRow[]>([]);
  const removed = shallowRef<ReadonlySet<string>>(new Set());
  const rows = computed(() => {
    const loaded = search.data.value ?? [];
    const all = added.value.length ? [...added.value, ...loaded] : loaded;
    return removed.value.size ? all.filter((r) => !removed.value.has(r.id)) : all;
  });
  const table = useClientDataset<RoleListRow>(rows, { valueFor: sortValue });
  watch(
    () => search.data.value,
    () => {
      added.value = [];
      removed.value = new Set();
      table.resetView();
    },
  );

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

  const busyId = ref<string | null>(null);

  async function copy(role: RoleListRow, name: string): Promise<boolean> {
    if (busyId.value) return false;
    const roleName = name.trim() || `${role.role_name} copy`;
    busyId.value = role.id;
    try {
      const created = await copyRole(session.http(), role.id, roleName);
      if (created) {
        added.value = [created, ...added.value];
        session.toastSuccess(`Role "${roleName}" created.`);
      } else {
        session.toastSuccess(`Role "${roleName}" created. Search again to see it.`);
      }
      return true;
    } catch {
      session.toastError('The role could not be copied. Please try again.');
      return false;
    } finally {
      busyId.value = null;
    }
  }

  async function remove(role: RoleListRow): Promise<void> {
    if (busyId.value) return;
    busyId.value = role.id;
    try {
      await deleteRole(session.http(), role.id);
      removed.value = new Set([...removed.value, role.id]);
      session.toastSuccess(`Role "${role.role_name}" deleted.`);
    } catch {
      session.toastError('The role could not be deleted. Please try again.');
    } finally {
      busyId.value = null;
    }
  }

  // Legacy onDownloadCsv: GET /user-roles with the searched filter (background worker general-config-user-roles).
  const exportPlan = computed<ExportPlan | null>(() => {
    const a = search.applied.value;
    if (!a) return null;
    return {
      fileName: 'User Role',
      roleKey: ROLES_KEY,
      action: 'read',
      formats: ['csv'],
      server: { request: () => ({ url: ROLES_ENDPOINT, params: { filter: a.filter } }) },
    };
  });

  return {
    canEdit: computed(() => can('update')),
    canPermission: computed(() => can('read-privilege')),
    canCopy: computed(() => can('write')),
    canDelete: computed(() => can('delete')),
    canExport: computed(() => can('read')),
    timeZone: filters.timeZone,
    values: filters.values,
    search,
    rows,
    table,
    filtersChanged,
    busyId,
    submit,
    reset,
    copy,
    remove,
    notify: (message) => {
      session.toastError(message);
    },
    exportPlan,
  };
}
