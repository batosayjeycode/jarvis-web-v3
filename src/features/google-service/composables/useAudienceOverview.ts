// Audience Overview tab state (ADR-014, ADR-015). Generate runs the chart and the four reports at once; each
// section shows its own result or error. Most Browsers / OS / Mobile Device hold every row (page, Display and
// sort are local). Most Visited Pages loads in chunks of at most 10,000 rows in a server order (default:
// pageviews, highest first); a page beyond them loads the chunk it needs, and a sort before everything is in
// asks the server (legacy DE-12309 windowed fetch).

import { computed, type ComputedRef, type Ref } from 'vue';
import type { UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import {
  ProgressiveDataset,
  useClientDataset,
  useProgressiveTable,
  type ClientDataset,
  type ProgressiveTable,
} from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import {
  AUDIENCE_ROLE,
  fetchLoadAllReport,
  fetchVisitorsPageviews,
  LOAD_ALL_REPORTS,
  mostVisitedSource,
  type AudienceReport,
} from '../api/audience';
import type { GaRow } from '../api/common';
import { byMetricDesc, MOST_VISITED_TABLE, reportColumns } from '../model/audience';
import {
  defaultScope,
  scopeFromQuery,
  scopeParams,
  scopeToQuery,
  type GaProperty,
  type GaScope,
} from '../model/filters';
import { sortValueFor, searchTextFor, type GaColumn } from '../model/table';
import { settle, type AppliedScope, type Section } from './useEcommerceOverview';
import { useGaAccess } from './useGaAccess';
import { useGaForm } from './useGaForm';
import { useGaProperties } from './useGaProperties';

export interface AudienceResult {
  views: Section<GaRow[]>;
  mostVisited: Section<ProgressiveDataset<GaRow>>;
  reports: Record<AudienceReport['key'], Section<GaRow[]>>;
}

export interface AudienceTable {
  report: AudienceReport;
  columns: GaColumn[];
  section: ComputedRef<Section<GaRow[]> | undefined>;
  table: ClientDataset<GaRow>;
}

export interface AudienceOverview {
  properties: UseQueryReturnType<GaProperty[], Error>;
  filters: Ref<GaScope>;
  timeZone: ComputedRef<string>;
  search: SearchQuery<AppliedScope, AudienceResult>;
  filtersChanged: ComputedRef<boolean>;
  mostVisited: ProgressiveTable<GaRow>;
  tables: AudienceTable[];
  canConfigure: ComputedRef<boolean>;
  notify: (message: string) => void;
  submit: () => Promise<void>;
  reset: () => Promise<void>;
}

export function useAudienceOverview(): AudienceOverview {
  const session = useSessionStore();
  const access = useGaAccess(AUDIENCE_ROLE);
  const properties = useGaProperties();
  const form = useGaForm<GaScope>({
    section: () => 'audience-overview',
    defaults: defaultScope,
    fromQuery: scopeFromQuery,
    toQuery: scopeToQuery,
    properties: properties.data,
  });

  const search = useSearchQuery<AppliedScope, AudienceResult>({
    key: (a) => ['google-service', 'audience', access.country.value, a.params],
    fetch: async (a, signal) => {
      const http = session.http();
      const chunk = session.loadingStrategy().chunkSize;
      const [views, mostVisited, ...reports] = await Promise.all([
        settle(fetchVisitorsPageviews(http, a.params, signal)),
        settle(ProgressiveDataset.open(mostVisitedSource(http, a.params), chunk, null, signal)),
        ...LOAD_ALL_REPORTS.map((r) =>
          settle(fetchLoadAllReport(http, r, a.params, signal).then((rows) => byMetricDesc(rows, r.metric))),
        ),
      ]);
      const byKey = Object.fromEntries(
        LOAD_ALL_REPORTS.map((r, i) => [r.key, reports[i] ?? { ok: true, value: [] }]),
      ) as AudienceResult['reports'];
      return { views, mostVisited, reports: byKey };
    },
    scope: () => [access.country.value],
  });

  const mostVisitedData = computed(() => {
    const s = search.data.value?.mostVisited;
    return s?.ok ? s.value : undefined;
  });
  const mostVisited = useProgressiveTable<GaRow>(mostVisitedData, {
    valueFor: sortValueFor(MOST_VISITED_TABLE),
    searchText: searchTextFor(MOST_VISITED_TABLE),
  });

  const tables: AudienceTable[] = LOAD_ALL_REPORTS.map((report) => {
    const columns = reportColumns(report);
    const section = computed(() => search.data.value?.reports[report.key]);
    const rows = computed(() => {
      const s = section.value;
      return s?.ok ? s.value : undefined;
    });
    return {
      report,
      columns,
      section,
      table: useClientDataset<GaRow>(rows, { valueFor: sortValueFor(columns), searchText: searchTextFor(columns) }),
    };
  });

  const filtersChanged = computed(() => {
    const applied = search.applied.value;
    return applied !== null && form.differs(applied.filters, form.filters.value);
  });

  const resetViews = (): void => {
    mostVisited.resetView();
    tables.forEach((t) => {
      t.table.resetView();
    });
  };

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
      resetViews(); // every Generate starts clean (legacy)
      await form.persist(snapshot);
      await search.submit({ filters: snapshot, params });
    } finally {
      submitting = false;
    }
  }

  async function reset(): Promise<void> {
    search.clear();
    resetViews();
    await form.resetForm();
  }

  return {
    properties,
    filters: form.filters,
    timeZone: form.timeZone,
    search,
    filtersChanged,
    mostVisited,
    tables,
    canConfigure: access.canConfigure,
    notify: (message) => {
      session.toastError(message);
    },
    submit,
    reset,
  };
}
