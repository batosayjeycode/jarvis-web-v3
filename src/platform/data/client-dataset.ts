// Rows held in memory, sorted, paged and resized locally (ADR-015). It has no way to fetch, by design.
// The progressive table (progressive-table.ts) uses its sort and page helpers once every record of a
// search is loaded; useClientDataset itself suits lists that are always loaded whole.

import { computed, shallowRef, watch, type ComputedRef, type Ref, type ShallowRef } from 'vue';
import { createRowSearch, type SearchText } from './table-search';

export type SortDirection = 'asc' | 'desc';
export interface ClientSort {
  key: string;
  direction: SortDirection;
}

/** Page sizes offered by default. Legacy shows 10 rows and allows at most 100. */
export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;

export type ValueFor<T> = (row: T, key: string) => unknown;

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

const asText = (v: unknown): string =>
  typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : JSON.stringify(v);

/** Numbers by value, text in natural order (case-insensitive), empty values last in both directions. */
export function compareValues(a: unknown, b: unknown): number {
  const emptyA = a === null || a === undefined || a === '';
  const emptyB = b === null || b === undefined || b === '';
  if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(asText(a), asText(b));
}

const defaultValue = (row: unknown, key: string): unknown => (row as Record<string, unknown>)[key];

/** A sorted copy (stable: ties keep the server order). Empty values stay last whichever the direction. */
export function sortClientRows<T>(
  rows: readonly T[],
  sort: ClientSort | null,
  valueFor: ValueFor<T> = defaultValue,
): T[] {
  if (!sort) return [...rows];
  const sign = sort.direction === 'asc' ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: valueFor(row, sort.key) }))
    .sort((x, y) => {
      const emptyX = x.value === null || x.value === undefined || x.value === '';
      const emptyY = y.value === null || y.value === undefined || y.value === '';
      if (emptyX !== emptyY) return emptyX ? 1 : -1;
      return sign * compareValues(x.value, y.value) || x.index - y.index;
    })
    .map((entry) => entry.row);
}

export const pageCountOf = (total: number, pageSize: number): number => Math.max(1, Math.ceil(total / pageSize));

export function pageSlice<T>(rows: readonly T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}

export interface ClientDatasetOptions<T> {
  pageSize?: number;
  /** How to read a column for sorting (default: `row[key]`). */
  valueFor?: ValueFor<T>;
  /** What the keyword search reads of a row (default: every value but `id`). See table-search.ts. */
  searchText?: SearchText<T>;
}

export interface ClientDataset<T> {
  sort: ShallowRef<ClientSort | null>;
  page: Readonly<Ref<number>>;
  pageSize: Readonly<Ref<number>>;
  /** Rows matching the keyword (every row without one). */
  total: ComputedRef<number>;
  /** Every row, whatever the keyword. */
  rowCount: ComputedRef<number>;
  pageCount: ComputedRef<number>;
  /** Every row in the current sort, whatever the keyword (for exports). */
  sortedRows: ComputedRef<T[]>;
  /** Rows matching the keyword, in the current sort. */
  matchingRows: ComputedRef<T[]>;
  /** Keyword search over the loaded rows; it never asks the server. */
  keyword: Readonly<Ref<string>>;
  setKeyword: (keyword: string) => void;
  /** The rows of the current page. */
  visibleRows: ComputedRef<T[]>;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  setSort: (sort: ClientSort | null) => void;
  /** Back to the initial view: no sort, no keyword, the initial page size, page 1 (Reset). */
  resetView: () => void;
}

/**
 * `rows` is the complete dataset from useSearchQuery (keep it in a shallowRef: a deep-reactive copy of
 * a large dataset costs memory and time). A new dataset, sort or page size goes back to page 1.
 */
export function useClientDataset<T>(
  rows: Readonly<Ref<readonly T[] | undefined>>,
  options: ClientDatasetOptions<T> = {},
): ClientDataset<T> {
  const sort = shallowRef<ClientSort | null>(null);
  const page = shallowRef(1);
  const pageSize = shallowRef(options.pageSize ?? DEFAULT_PAGE_SIZE);
  const valueFor = options.valueFor ?? defaultValue;

  const keyword = shallowRef('');
  const search = createRowSearch(options.searchText);

  const sortedRows = computed(() => sortClientRows(rows.value ?? [], sort.value, valueFor));
  const matchingRows = computed(() => [...search(sortedRows.value, keyword.value)]);
  const total = computed(() => matchingRows.value.length);
  const rowCount = computed(() => rows.value?.length ?? 0);
  const pageCount = computed(() => pageCountOf(total.value, pageSize.value));
  const visibleRows = computed(() => pageSlice(matchingRows.value, page.value, pageSize.value));

  watch(rows, () => {
    page.value = 1;
  });

  return {
    sort,
    page,
    pageSize,
    total,
    rowCount,
    pageCount,
    sortedRows,
    matchingRows,
    visibleRows,
    keyword,
    setKeyword: (next) => {
      if (next === keyword.value) return;
      keyword.value = next;
      page.value = 1;
    },
    setPage: (next) => {
      page.value = Math.min(Math.max(1, Math.trunc(next)), pageCount.value);
    },
    setPageSize: (size) => {
      if (!Number.isInteger(size) || size <= 0) return;
      pageSize.value = size;
      page.value = 1;
    },
    setSort: (next) => {
      sort.value = next;
      page.value = 1;
    },
    resetView: () => {
      sort.value = null;
      keyword.value = '';
      pageSize.value = options.pageSize ?? DEFAULT_PAGE_SIZE;
      page.value = 1;
    },
  };
}
