// Ecommerce Overview tab state (ADR-014): Generate runs both reports at once. Each section shows its own
// result or error (legacy loaded them separately); Try again repeats the Generate. The list holds every
// promotion; page, Display, sort and totals are local.

import { computed, type ComputedRef, type Ref } from 'vue';
import type { UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { useClientDataset, type ClientDataset } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import type { GaRow } from '../api/common';
import { ECOMMERCE_ROLE, fetchPromotionList, fetchPromotionViews } from '../api/ecommerce';
import { PROMOTION_COLUMNS, PROMOTION_FOOTER } from '../model/ecommerce';
import {
  defaultScope,
  scopeFromQuery,
  scopeParams,
  scopeToQuery,
  type GaProperty,
  type GaScope,
  type GaScopeParams,
} from '../model/filters';
import { footerRows, searchTextFor, sortValueFor } from '../model/table';
import { useGaAccess } from './useGaAccess';
import { useGaForm } from './useGaForm';
import { useGaProperties } from './useGaProperties';

export interface AppliedScope {
  filters: GaScope;
  params: GaScopeParams;
}

/** A section's own outcome. */
export type Section<T> = { ok: true; value: T } | { ok: false; error: unknown };

export interface EcommerceResult {
  views: Section<GaRow[]>;
  list: Section<GaRow[]>;
}

export interface EcommerceOverview {
  properties: UseQueryReturnType<GaProperty[], Error>;
  filters: Ref<GaScope>;
  timeZone: ComputedRef<string>;
  search: SearchQuery<AppliedScope, EcommerceResult>;
  filtersChanged: ComputedRef<boolean>;
  listRows: ComputedRef<GaRow[] | undefined>;
  table: ClientDataset<GaRow>;
  footRows: ComputedRef<GaRow[]>;
  canConfigure: ComputedRef<boolean>;
  notify: (message: string) => void;
  submit: () => Promise<void>;
  reset: () => Promise<void>;
}

/** Runs a request and keeps its failure as data, so one section's error does not hide the other. */
export const settle = <T>(promise: Promise<T>): Promise<Section<T>> =>
  promise.then(
    (value): Section<T> => ({ ok: true, value }),
    (error: unknown): Section<T> => {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      return { ok: false, error };
    },
  );

export function useEcommerceOverview(): EcommerceOverview {
  const session = useSessionStore();
  const access = useGaAccess(ECOMMERCE_ROLE);
  const properties = useGaProperties();
  const form = useGaForm<GaScope>({
    section: () => 'ecommerce-overview',
    defaults: defaultScope,
    fromQuery: scopeFromQuery,
    toQuery: scopeToQuery,
    properties: properties.data,
  });

  const search = useSearchQuery<AppliedScope, EcommerceResult>({
    key: (a) => ['google-service', 'ecommerce', access.country.value, a.params],
    fetch: async (a, signal) => {
      const http = session.http();
      const [views, list] = await Promise.all([
        settle(fetchPromotionViews(http, a.params, signal)),
        settle(fetchPromotionList(http, a.params, signal)),
      ]);
      return { views, list };
    },
    scope: () => [access.country.value],
  });

  const listRows = computed(() => {
    const list = search.data.value?.list;
    return list?.ok ? list.value : undefined;
  });
  const table = useClientDataset<GaRow>(listRows, {
    valueFor: sortValueFor(PROMOTION_COLUMNS),
    searchText: searchTextFor(PROMOTION_COLUMNS),
  });
  const footRows = computed(() =>
    footerRows(PROMOTION_COLUMNS, table.visibleRows.value, listRows.value ?? [], PROMOTION_FOOTER),
  );

  const filtersChanged = computed(() => {
    const applied = search.applied.value;
    return applied !== null && form.differs(applied.filters, form.filters.value);
  });

  let submitting = false;
  async function submit(): Promise<void> {
    if (submitting || search.isLoading.value) return;
    const snapshot: GaScope = { ...form.filters.value };
    const params = scopeParams(snapshot);
    if (!params) {
      session.toastError('Please select Property');
      return;
    }
    submitting = true;
    try {
      table.resetView(); // every Generate starts clean: no sort, page 1, Display 10 (legacy)
      await form.persist(snapshot);
      await search.submit({ filters: snapshot, params });
    } finally {
      submitting = false;
    }
  }

  async function reset(): Promise<void> {
    search.clear();
    table.resetView();
    await form.resetForm();
  }

  return {
    properties,
    filters: form.filters,
    timeZone: form.timeZone,
    search,
    filtersChanged,
    listRows,
    table,
    footRows,
    canConfigure: access.canConfigure,
    notify: (message) => {
      session.toastError(message);
    },
    submit,
    reset,
  };
}
