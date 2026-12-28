// Page state for Sinclair Footfall, following ADR-014 (explicit Search):
//   filterState (`filters`)        the form; editing it (Period Type included) never requests anything.
//   applied     (`search.applied`) set only by Search.
//   mainData    (`search.data`)    one response with every row of the range(s), grouped by period.
// Each block (Period, and Period Compare with Compare) has its own table: sort, page and page size are local,
// so nothing is requested after Search. The URL keeps the last searched filters (legacy keys); it refills the
// form and never loads data. See ../README.md.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { sameQuery } from '@/platform/url';
import { countryTimezone } from '@/platform/country';
import { todayIn } from '@/platform/format/date-presets';
import type { ExportPlan } from '@/platform/export';
import { useClientDataset, type ClientDataset } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { fetchStores, storesQueryKey, type StoreOption } from '@/features/resources';
import { ENDPOINT, fetchFootfall, ROLE_KEY } from '../api/footfall';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  type FootfallFilters,
  type FootfallParams,
} from '../model/filters';
import {
  buildBlocks,
  sortValue,
  storeColumns,
  sumRows,
  type FootfallBlock,
  type FootfallResponse,
  type FootfallRow,
  type StoreColumn,
} from '../model/report';

export const MENU_NAME = 'sinclair_footfall';

/** One submitted search. */
export interface AppliedFootfall {
  filters: FootfallFilters;
  params: FootfallParams;
}

/** A block with its own table state and footer rows. */
export interface FootfallSection {
  block: FootfallBlock;
  table: ClientDataset<FootfallRow>;
  /** Legacy Subtotal: the rows of the current page. */
  subtotal: Record<string, number>;
}

export interface SinclairFootfall {
  notify: (message: string) => void;
  canRead: ComputedRef<boolean>;
  canExport: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  timeZone: ComputedRef<string>;
  /** filterState: the form's values. Editing them sends nothing. */
  filters: Ref<FootfallFilters>;
  search: SearchQuery<AppliedFootfall, FootfallResponse>;
  filtersChanged: ComputedRef<boolean>;
  stores: UseQueryReturnType<StoreOption[], Error>;
  /** The store columns of the result (empty before a search). */
  columns: ComputedRef<StoreColumn[]>;
  /** Blocks with rows; empty when the search found nothing. */
  sections: ComputedRef<FootfallSection[]>;
  /** How this menu exports (null until there is something to export). */
  exportPlan: ComputedRef<ExportPlan | null>;
  submit: () => Promise<void>;
  reset: () => Promise<void>;
}

export function useSinclairFootfall(): SinclairFootfall {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();

  const can = (action: string, roleKey = ROLE_KEY): boolean => hasAccess(session.state.session, roleKey, action);
  const canRead = computed(() => can('read'));
  const canExport = computed(() => can('export-data'));
  const canConfigure = computed(() => can('read', 'general-config.user-roles'));
  const country = computed(() => session.state.activeCountry ?? 'id');
  const timeZone = computed(() => countryTimezone(country.value));

  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    return typeof code === 'string' && code ? { country_code: code } : {};
  };
  const urlForm = (f: FootfallFilters): Record<string, string> => ({ ...baseQuery(), ...filtersToQuery(f) });
  const fromUrl = (query: LocationQuery): FootfallFilters =>
    filtersFromQuery(query, defaultFilters(todayIn(timeZone.value)));

  // filterState starts from the URL (the last searched filters) or the defaults. A URL or country change made
  // elsewhere refills the form; it never loads data.
  const filters = ref<FootfallFilters>(fromUrl(route.query));
  watch(
    () => [route.query, country.value] as const,
    ([query]) => {
      if (sameQuery(urlForm(filters.value), query)) return; // our own Search wrote it
      filters.value = fromUrl(query);
    },
  );

  const search = useSearchQuery<AppliedFootfall, FootfallResponse>({
    key: (a) => ['sinclair', 'footfall', country.value, a.params],
    fetch: (a, signal) => fetchFootfall(session.http(), a.params, signal),
    // Results for another country are not shown; the page returns to its initial state.
    scope: () => [country.value],
  });

  // Supporting data: the store list, shared with other pages, fetched once per country.
  const stores = useQuery({
    queryKey: computed(() => storesQueryKey(country.value)),
    queryFn: ({ signal }) => fetchStores(session.http(), signal),
    enabled: canRead,
    staleTime: Infinity,
  });

  const report = computed(() => {
    const applied = search.applied.value;
    const data = search.data.value;
    if (!applied || !data) return null;
    const columns = storeColumns(applied.filters, data);
    return { columns, blocks: columns.length ? buildBlocks(applied.filters, data, columns) : [] };
  });
  const columns = computed(() => report.value?.columns ?? []);
  const blockOf = (key: FootfallBlock['key']): FootfallBlock | undefined =>
    report.value?.blocks.find((b) => b.key === key);

  const periodTable = useClientDataset<FootfallRow>(
    computed(() => blockOf('period')?.rows),
    { valueFor: sortValue },
  );
  const compareTable = useClientDataset<FootfallRow>(
    computed(() => blockOf('compare')?.rows),
    { valueFor: sortValue },
  );
  // Legacy: a new search starts unsorted (server order, oldest first).
  watch(search.applied, () => {
    periodTable.setSort(null);
    compareTable.setSort(null);
  });

  const sections = computed<FootfallSection[]>(() =>
    (report.value?.blocks ?? []).map((block) => {
      const table = block.key === 'period' ? periodTable : compareTable;
      return { block, table, subtotal: sumRows(table.visibleRows.value, columns.value) };
    }),
  );

  const filtersChanged = computed(() => {
    const applied = search.applied.value;
    return applied !== null && !sameQuery(filtersToQuery(applied.filters), filtersToQuery(filters.value));
  });

  let submitting = false;
  async function submit(): Promise<void> {
    if (submitting || search.isLoading.value) return;
    submitting = true;
    try {
      // A plain copy: the applied search must not change when the form is edited afterwards.
      const snapshot = JSON.parse(JSON.stringify(filters.value)) as FootfallFilters;
      const query = urlForm(snapshot);
      // Persist the searched filters (replace: a search is not a page in the history).
      if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
      await search.submit({ filters: snapshot, params: requestParams(snapshot) });
    } finally {
      submitting = false;
    }
  }

  async function reset(): Promise<void> {
    search.clear();
    periodTable.resetView();
    compareTable.resetView();
    await router.replace({ path: route.path, query: baseQuery() });
    filters.value = fromUrl(route.query);
  }

  // Legacy (sinclair/footfall.vue onDownloadCsv): a background CSV from the worker v2-sinclair-footfall, with
  // the searched filters, each block's current sort (the Date column is `created_at`; no sort = server
  // order) and skip 0 / limit 10 as legacy sends them.
  const sortParams = (
    sort: { key: string; direction: 'asc' | 'desc' } | null,
    by: string,
    type: string,
  ): Record<string, string> =>
    sort ? { [by]: sort.key === 'date' ? 'created_at' : sort.key, [type]: sort.direction.toUpperCase() } : {};
  const exportPlan = computed<ExportPlan | null>(() => {
    const applied = search.applied.value;
    if (!applied || !sections.value.length) return null;
    return {
      fileName: 'Sinclar Footfall', // legacy file name, typo included
      roleKey: ROLE_KEY,
      formats: ['csv'],
      server: {
        request: () => ({
          url: ENDPOINT,
          params: {
            ...applied.params,
            ...sortParams(periodTable.sort.value, 'order_by', 'order_by_type'),
            ...sortParams(compareTable.sort.value, 'order_by_compare', 'order_by_type_compare'),
            skip: 0,
            limit: 10,
          },
        }),
      },
    };
  });

  return {
    notify: (message: string) => {
      session.toastError(message);
    },
    canRead,
    canExport,
    canConfigure,
    timeZone,
    filters,
    search,
    filtersChanged,
    stores,
    columns,
    sections,
    exportPlan,
    submit,
    reset,
  };
}
