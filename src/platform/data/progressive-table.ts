// The display side of progressive chunk loading (ADR-015, amended): sort, page and page size over one
// search's ProgressiveDataset, loading only the chunks a page needs.
//
//   page / page size  → the rows come from memory; a page beyond the loaded range loads the chunk(s) it
//                       covers, once. Page counts always use the server's total.
//   sort, all loaded  → in memory, no request.
//   sort, not all     → the server sorts (if the endpoint can, over every record) into a new dataset: one
//                       chunk-sized request. A column the endpoint cannot sort is not sortable until every
//                       record is loaded (`canSort`); a sort never loads the rest of the records by itself,
//                       and never sorts only the loaded part.
//   filter            → needs every record: the remaining chunks load first, then it runs in memory.
//   keyword search    → in memory, never a request: it works once every record is in memory (`complete`) and
//                       waits otherwise (table-search.ts).
//
// Every dataset of the current search is kept by sort, so going back to an order costs no request. A new
// search (a new `source` value) drops them all: records of two searches are never mixed.

import { computed, getCurrentScope, onScopeDispose, shallowRef, watch, type ComputedRef, type Ref } from 'vue';
import {
  DEFAULT_PAGE_SIZE,
  pageCountOf,
  pageSlice,
  sortClientRows,
  type ClientSort,
  type ValueFor,
} from './client-dataset';
import type { ProgressiveDataset } from './progressive-dataset';
import { createRowSearch, searchTerms, type SearchText } from './table-search';

export interface LoadAllProgress {
  loaded: number;
  total: number;
}

export interface ProgressiveTableOptions<T> {
  pageSize?: number;
  /** How to read a column for an in-memory sort (default: `row[key]`). */
  valueFor?: ValueFor<T>;
  /** Rows to keep, or null for none. A filter needs every record, so the rest loads first. */
  filter?: Readonly<Ref<((rows: readonly T[]) => readonly T[]) | null>>;
  /** What the keyword search reads of a row (default: every value but `id`). */
  searchText?: SearchText<T>;
}

export interface ProgressiveTable<T> {
  sort: Readonly<Ref<ClientSort | null>>;
  page: Readonly<Ref<number>>;
  pageSize: Readonly<Ref<number>>;
  /** Matching records: the server's total, or the filtered count. */
  total: ComputedRef<number>;
  pageCount: ComputedRef<number>;
  /** Records in memory for the current order. */
  loadedRecords: ComputedRef<number>;
  /** Every matching record is in memory. */
  complete: ComputedRef<boolean>;
  /** Keyword search over the records in memory; applied only while `complete` (it never loads the rest). */
  keyword: Readonly<Ref<string>>;
  setKeyword: (keyword: string) => void;
  /** Records before the keyword (the server's total, or the filtered count). */
  rowCount: ComputedRef<number>;
  /** The rows of the current page; empty while they load. */
  visibleRows: ComputedRef<T[]>;
  /** A chunk, a server sort or the remaining records are loading. */
  loading: ComputedRef<boolean>;
  /** Progress while the remaining records load (filter, in-memory sort, export); null otherwise. */
  progress: Readonly<Ref<LoadAllProgress | null>>;
  /** The last failed load, or null. */
  error: Readonly<Ref<unknown>>;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  /** Sorts; a sort that `canSort` refuses is ignored (no request, the order stays). */
  setSort: (sort: ClientSort | null) => void;
  /**
   * Whether a column can be sorted now: everything is loaded (in memory) or the endpoint sorts it (one
   * request). Pages mark other columns not sortable, so a sort never downloads the whole result.
   */
  canSort: (key: string) => boolean;
  /** Back to the initial view: the default rows per page and page 1 (a page's Reset). */
  resetView: () => void;
  /** Repeats the failed load. */
  retry: () => void;
  /** Stops loading the remaining records (keeps what arrived) and returns to the loaded order. */
  cancel: () => void;
  /** Every matching record in the shown order and filter, loading the rest first (exports). */
  allRows: () => Promise<T[]>;
}

const sortKey = (sort: ClientSort | null): string => (sort ? `${sort.key}:${sort.direction}` : '');
const sameSort = (a: ClientSort | null, b: ClientSort | null): boolean => sortKey(a) === sortKey(b);
const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError';

export function useProgressiveTable<T>(
  source: Readonly<Ref<ProgressiveDataset<T> | undefined>>,
  options: ProgressiveTableOptions<T> = {},
): ProgressiveTable<T> {
  const valueFor = options.valueFor;
  const filter = options.filter;

  const current = shallowRef<ProgressiveDataset<T> | undefined>(source.value);
  const byOrder = new Map<string, ProgressiveDataset<T>>();
  const version = shallowRef(0);
  const sort = shallowRef<ClientSort | null>(null);
  const page = shallowRef(1);
  const initialPageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
  const pageSize = shallowRef(initialPageSize);
  const active = shallowRef(0);
  const progress = shallowRef<LoadAllProgress | null>(null);
  const error = shallowRef<unknown>(null);
  let generation = 0;
  let unsubscribe: (() => void) | null = null;
  let allController: AbortController | null = null;
  let sortController: AbortController | null = null;
  let lastFailed: (() => void) | null = null;

  const bump = (): void => {
    version.value += 1;
  };
  /** Makes a computed re-run when a chunk lands (the datasets themselves are not reactive). */
  const dependOnChunks = (): number => version.value;
  function show(dataset: ProgressiveDataset<T> | undefined): void {
    unsubscribe?.();
    unsubscribe = dataset ? dataset.subscribe(bump) : null;
    current.value = dataset;
    bump();
  }
  function adopt(dataset: ProgressiveDataset<T> | undefined): void {
    generation += 1;
    allController?.abort();
    sortController?.abort();
    for (const d of byOrder.values()) if (d !== dataset) d.dispose();
    byOrder.clear();
    if (dataset) byOrder.set(sortKey(dataset.sort), dataset);
    sort.value = null;
    page.value = 1;
    active.value = 0;
    progress.value = null;
    error.value = null;
    lastFailed = null;
    show(dataset);
  }
  adopt(source.value);
  watch(source, (next) => {
    adopt(next);
  });

  /** Runs a load for the current search; its failure becomes `error` (Retry repeats `again`). */
  async function track(work: Promise<void>, again: () => void): Promise<boolean> {
    const gen = generation;
    active.value += 1;
    try {
      await work;
      if (gen === generation && lastFailed === again) {
        error.value = null;
        lastFailed = null;
      }
      return gen === generation;
    } catch (e) {
      if (gen === generation && !isAbort(e)) {
        error.value = e;
        lastFailed = again;
      }
      return false;
    } finally {
      if (gen === generation) active.value = Math.max(0, active.value - 1);
    }
  }

  const complete = computed(() => {
    dependOnChunks();
    return current.value?.complete ?? false;
  });
  const keyword = shallowRef('');
  const search = createRowSearch(options.searchText);
  const filterFn = computed<((rows: readonly T[]) => readonly T[]) | null>(() => {
    const keep = filter?.value ?? null;
    const word = keyword.value;
    // Only over records already in memory: a keyword never loads the remaining chunks.
    if (!searchTerms(word).length || !complete.value) return keep;
    return (rows) => search(keep ? keep(rows) : rows, word);
  });
  const filteredCount = computed(() => {
    const keep = filter?.value ?? null;
    if (!keep) return current.value?.total ?? 0;
    dependOnChunks();
    const d = current.value;
    return d?.complete ? keep(d.allRows()).length : 0;
  });

  /** Every record in the shown order and filter; only once the current dataset is complete. */
  const localRows = computed<T[] | null>(() => {
    dependOnChunks();
    const d = current.value;
    if (!d?.complete) return null;
    let rows: readonly T[] = d.allRows();
    if (d.sort !== null && !sameSort(sort.value, d.sort) && d.defaultCompare) {
      rows = [...rows].sort(d.defaultCompare); // back to the endpoint's order before any other sort
    }
    const keep = filterFn.value;
    if (keep) rows = keep(rows);
    return sameSort(sort.value, d.sort) ? [...rows] : sortClientRows(rows, sort.value, valueFor);
  });

  const total = computed(() => {
    if (filterFn.value) return localRows.value?.length ?? 0;
    return current.value?.total ?? 0;
  });
  const pageCount = computed(() => pageCountOf(total.value, pageSize.value));
  const loadedRecords = computed(() => {
    dependOnChunks();
    return current.value?.loaded ?? 0;
  });

  const visibleRows = computed<T[]>(() => {
    dependOnChunks();
    const d = current.value;
    if (!d) return [];
    const local = localRows.value;
    if (local) return pageSlice(local, page.value, pageSize.value);
    if (filterFn.value || !sameSort(sort.value, d.sort)) return []; // waiting for the rest or a re-sort
    const start = (page.value - 1) * pageSize.value;
    const end = start + pageSize.value;
    return d.hasRange(start, end) ? d.rows(start, end) : [];
  });

  function ensurePage(): void {
    const d = current.value;
    if (!d || d.complete || filterFn.value || !sameSort(sort.value, d.sort)) return;
    const start = (page.value - 1) * pageSize.value;
    const end = start + pageSize.value;
    if (d.hasRange(start, end)) return;
    void track(d.ensureRange(start, end), ensurePage);
  }

  /** Loads every remaining record of the current dataset, with progress and Cancel. */
  async function loadAll(): Promise<boolean> {
    const d = current.value;
    if (!d) return false;
    if (d.complete) return true;
    allController?.abort();
    const controller = new AbortController();
    allController = controller;
    const done = await track(
      d.ensureAll((p) => {
        if (allController === controller) progress.value = p;
      }, controller.signal),
      () => void loadAll(),
    );
    if (allController === controller) {
      allController = null;
      progress.value = null;
    }
    return done && current.value === d && d.complete;
  }

  /** Shows the dataset of `next` order: a kept one, or a new server-sorted one. */
  async function reorder(next: ClientSort | null): Promise<void> {
    const kept = byOrder.get(sortKey(next));
    if (kept) {
      show(kept);
      ensurePage();
      return;
    }
    const d = current.value;
    if (!d) return;
    sortController?.abort();
    const controller = new AbortController();
    sortController = controller;
    let opened: ProgressiveDataset<T> | undefined;
    const ok = await track(
      d.withSort(next, controller.signal).then((ds) => {
        opened = ds;
      }),
      () => void reorder(next),
    );
    if (sortController === controller) sortController = null;
    if (!ok || !opened || controller.signal.aborted || !sameSort(sort.value, next)) {
      opened?.dispose();
      return;
    }
    byOrder.set(sortKey(next), opened);
    show(opened);
  }

  function applySort(next: ClientSort | null): void {
    const d = current.value;
    if (!d) return;
    // Any complete dataset of this search can serve every order in memory.
    const full = [...byOrder.values()].find((x) => x.complete);
    if (full) {
      if (full !== d) show(full);
      if (next === null && full.sort !== null && !full.defaultCompare) void reorder(null);
      return;
    }
    if (sameSort(next, d.sort)) return;
    void reorder(next); // allowed() guarantees a kept order, the default order or a server sort
  }

  /** A sort that needs no download of the remaining records. */
  function allowed(next: ClientSort | null): boolean {
    dependOnChunks();
    const d = current.value;
    if (!d || next === null) return true;
    if ([...byOrder.values()].some((x) => x.complete)) return true;
    return byOrder.has(sortKey(next)) || d.canSortOnServer(next);
  }

  watch(filterFn, (keep) => {
    page.value = 1;
    if (keep && !complete.value) void loadAll();
    else ensurePage();
  });

  if (getCurrentScope()) {
    onScopeDispose(() => {
      generation += 1;
      unsubscribe?.();
      allController?.abort();
      sortController?.abort();
      for (const d of byOrder.values()) d.dispose();
    });
  }

  return {
    sort,
    page,
    pageSize,
    total,
    pageCount,
    loadedRecords,
    complete,
    keyword,
    setKeyword: (next) => {
      keyword.value = next;
    },
    rowCount: filteredCount,
    visibleRows,
    loading: computed(() => active.value > 0),
    progress,
    error,
    setPage: (next) => {
      page.value = Math.min(Math.max(1, Math.trunc(next)), pageCount.value);
      ensurePage();
    },
    setPageSize: (size) => {
      if (!Number.isInteger(size) || size <= 0) return;
      pageSize.value = size;
      page.value = 1;
      ensurePage();
    },
    setSort: (next) => {
      if (!allowed(next)) return;
      sort.value = next;
      page.value = 1;
      applySort(next);
    },
    canSort: (key) => allowed({ key, direction: 'asc' }) && allowed({ key, direction: 'desc' }),
    resetView: () => {
      keyword.value = '';
      pageSize.value = initialPageSize;
      page.value = 1;
    },
    retry: () => {
      const again = lastFailed;
      error.value = null;
      lastFailed = null;
      again?.();
    },
    cancel: () => {
      allController?.abort();
      allController = null;
      progress.value = null;
      const d = current.value;
      if (d && !d.complete) sort.value = d.sort; // the requested in-memory sort cannot run without the rest
    },
    allRows: async () => {
      if (!(await loadAll())) throw new DOMException('Loading the remaining records stopped.', 'AbortError');
      return localRows.value ?? [];
    },
  };
}
