// User Traffic tab state (ADR-014): Search loads every row once (`is_load_all`); page, Display, sort and the
// Subtotal / Grand Total rows are local. Export queues the legacy background CSV.

import { computed, type ComputedRef, type Ref } from 'vue';
import type { UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import type { ExportPlan } from '@/platform/export';
import { useClientDataset, type ClientDataset } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import type { GaRow } from '../api/common';
import { fetchTraffic, TRAFFIC_ENDPOINT, TRAFFIC_ROLE, type TrafficParams } from '../api/user-traffic';
import type { GaProperty } from '../model/filters';
import { footerRows, searchTextFor, sortValueFor } from '../model/table';
import {
  TRAFFIC_COLUMNS,
  TRAFFIC_FOOTER,
  trafficDefaults,
  trafficFromQuery,
  trafficParams,
  trafficToQuery,
  type TrafficFilters,
} from '../model/user-traffic';
import { useGaAccess } from './useGaAccess';
import { useGaForm } from './useGaForm';
import { useGaProperties } from './useGaProperties';

export interface AppliedTraffic {
  filters: TrafficFilters;
  params: TrafficParams;
}

export interface UserTraffic {
  properties: UseQueryReturnType<GaProperty[], Error>;
  filters: Ref<TrafficFilters>;
  timeZone: ComputedRef<string>;
  search: SearchQuery<AppliedTraffic, GaRow[]>;
  filtersChanged: ComputedRef<boolean>;
  table: ClientDataset<GaRow>;
  footRows: ComputedRef<GaRow[]>;
  /** The keywords of the shown result, per column, for highlighting. */
  marks: ComputedRef<Readonly<Record<string, string>>>;
  canExport: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  exportPlan: ComputedRef<ExportPlan | null>;
  notify: (message: string) => void;
  submit: () => Promise<void>;
  reset: () => Promise<void>;
}

export function useUserTraffic(): UserTraffic {
  const session = useSessionStore();
  const access = useGaAccess(TRAFFIC_ROLE);
  const properties = useGaProperties();
  const form = useGaForm<TrafficFilters>({
    section: () => 'influencer-performance',
    defaults: trafficDefaults,
    fromQuery: trafficFromQuery,
    toQuery: trafficToQuery,
    properties: properties.data,
  });

  const search = useSearchQuery<AppliedTraffic, GaRow[]>({
    key: (a) => ['google-service', 'user-traffic', access.country.value, a.params],
    fetch: (a, signal) => fetchTraffic(session.http(), a.params, signal),
    scope: () => [access.country.value],
  });

  const table = useClientDataset<GaRow>(search.data, {
    valueFor: sortValueFor(TRAFFIC_COLUMNS),
    searchText: searchTextFor(TRAFFIC_COLUMNS),
  });
  const footRows = computed(() =>
    footerRows(TRAFFIC_COLUMNS, table.visibleRows.value, search.data.value ?? [], TRAFFIC_FOOTER),
  );
  const marks = computed(() => {
    const f = search.applied.value?.filters;
    return { source_medium: f?.source.trim() ?? '', campaign: f?.campaign.trim() ?? '' };
  });

  const filtersChanged = computed(() => {
    const applied = search.applied.value;
    return applied !== null && form.differs(applied.filters, form.filters.value);
  });

  let submitting = false;
  async function submit(): Promise<void> {
    if (submitting || search.isLoading.value) return;
    const snapshot: TrafficFilters = { ...form.filters.value };
    const params = trafficParams(snapshot);
    if (!params) {
      session.toastError('Please select Property');
      return;
    }
    submitting = true;
    try {
      table.resetView(); // every Search starts unsorted, on page 1 (legacy resets the local table)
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

  // Legacy onDownloadCsv: the background CSV (worker ga-influencer-performance, which also adds the Grand
  // Total row), with the searched filters and the table's sort; no paging.
  const exportPlan = computed<ExportPlan | null>(() => {
    const applied = search.applied.value;
    if (!applied || !search.data.value?.length) return null;
    return {
      fileName: 'User Traffic',
      roleKey: TRAFFIC_ROLE,
      formats: ['csv'],
      server: {
        request: () => {
          const sort = table.sort.value;
          const order = sort ? { order_by: sort.key, order_by_type: sort.direction.toUpperCase() } : {};
          return { url: TRAFFIC_ENDPOINT, params: { ...applied.params, ...order } };
        },
      },
    };
  });

  return {
    properties,
    filters: form.filters,
    timeZone: form.timeZone,
    search,
    filtersChanged,
    table,
    footRows,
    marks,
    canExport: access.canExport,
    canConfigure: access.canConfigure,
    exportPlan,
    notify: (message) => {
      session.toastError(message);
    },
    submit,
    reset,
  };
}
