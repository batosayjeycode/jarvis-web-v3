// Top Sales: rows for the chosen Rank By, loaded after a Search and kept per Rank By until the next Search
// (legacy allDataTopSales*). Filter Option, paging, sorting and the Subtotal run on the loaded rows.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { useClientDataset, type ClientDataset } from '@/platform/data';
import { fetchTopSales, type RankBy, type TopSalesResponse } from '../api/sales-operation';
import {
  matchTopFilter,
  parseTopRow,
  searchTopOptions,
  topSubtotal,
  type TopFilterOption,
  type TopRow,
} from '../model/top-sales';
import type { SalesOperation } from './useSalesOperation';

export interface TopSales {
  rankBy: Ref<RankBy>;
  query: UseQueryReturnType<TopSalesResponse, Error>;
  rows: ComputedRef<TopRow[]>;
  filter: Ref<string[]>;
  keyword: Ref<string>;
  /** Matches for the keyword plus the selected options (so their tags keep a label). */
  options: ComputedRef<TopFilterOption[]>;
  table: ClientDataset<TopRow>;
  subtotal: ComputedRef<Record<string, number>>;
  grandTotal: ComputedRef<Record<string, string | number | null> | null>;
}

export function useTopSales(page: SalesOperation): TopSales {
  const session = useSessionStore();
  const rankBy = ref<RankBy>('brand');

  const query = useQuery({
    queryKey: computed(() => [
      'b2c-sales',
      'sod',
      'top-sales',
      page.country.value,
      page.applied.value?.id ?? 0,
      rankBy.value,
    ]),
    queryFn: ({ signal }) => {
      const a = page.applied.value;
      if (!a) throw new Error('No search');
      return fetchTopSales(session.http(), a.params, rankBy.value, signal);
    },
    enabled: computed(() => page.applied.value !== null && page.active.value.has('top_sales')),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    retry: 0,
  });

  const meta = computed(() => query.data.value?.meta ?? null);
  const all = computed(() => (query.data.value?.rows ?? []).map((r, i) => parseTopRow(r, i, meta.value)));
  const filter = ref<string[]>([]);
  const keyword = ref('');
  watch([rankBy, () => page.applied.value?.id], () => {
    filter.value = [];
    keyword.value = '';
  });
  const rows = computed(() => matchTopFilter(all.value, filter.value));
  const options = computed<TopFilterOption[]>(() => {
    const found = searchTopOptions(all.value, rankBy.value, keyword.value);
    const ids = new Set(found.map((o) => o.value));
    const picked = filter.value
      .filter((v) => !ids.has(v))
      .map((v) => ({ value: v, label: v.slice(v.indexOf(':') + 1), group: 'Selected' }));
    return [...picked, ...found];
  });

  const table = useClientDataset<TopRow>(rows, { valueFor: (row, key) => row.cells[key] ?? null });
  watch([() => query.data.value, filter], () => {
    table.resetView();
  });

  const grandTotal = computed(() => {
    const raw = query.data.value?.grandTotal;
    return raw ? parseTopRow(raw, 0, meta.value).cells : null;
  });
  const subtotal = computed(() => topSubtotal(table.visibleRows.value, grandTotal.value));

  return { rankBy, query, rows, filter, keyword, options, table, subtotal, grandTotal };
}
