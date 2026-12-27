// Main data loads only on an explicit Search / Generate (ADR-014). This composable is the only way a
// feature loads its main data: it has no reactive key, so no filter change, route change, mount,
// window focus or reconnect can start a request. Supporting data (option lists) keeps using useQuery.
//
//   filterState         → owned by the feature (what the user is editing)
//   appliedFilterState  → `applied`: set only by submit()
//   mainData            → `data`: always the result of `applied`, never of anything else

import { computed, getCurrentScope, onScopeDispose, shallowRef, watch, type ComputedRef, type Ref } from 'vue';
import { useQueryClient, type QueryKey } from '@tanstack/vue-query';

export type SearchStatus = 'idle' | 'loading' | 'success' | 'error';

/** How far a multi-request load has come (records loaded of the server's total). */
export interface LoadProgress {
  loaded: number;
  total: number;
}

export interface SearchQueryOptions<P, R> {
  /** Cache key for one submitted search (scope it by country, like every key). */
  key: (applied: P) => QueryKey;
  /** `report` publishes progress for loads made of several requests (chunked loading, ADR-015). */
  fetch: (applied: P, signal: AbortSignal, report: (progress: LoadProgress) => void) => Promise<R>;
  /**
   * Results belong to this scope (country, tab, …). When it changes, the applied search and its
   * results are dropped and the view returns to its initial state. Nothing is re-fetched.
   */
  scope?: () => unknown;
}

export interface SearchQuery<P, R> {
  /** The submitted search (`appliedFilterState`), or null before the first Search. */
  applied: Readonly<Ref<P | null>>;
  /** Results of `applied` (`mainData`). Cleared when a new search starts, so they never look current for other filters. */
  data: Readonly<Ref<R | undefined>>;
  error: Readonly<Ref<unknown>>;
  status: Readonly<Ref<SearchStatus>>;
  isLoading: ComputedRef<boolean>;
  /** Progress of the running load, when its fetch reports any; null otherwise. */
  progress: Readonly<Ref<LoadProgress | null>>;
  /** When `data` arrived (ms since epoch), or null. */
  updatedAt: Readonly<Ref<number | null>>;
  /** Search / Generate. Ignored while a search is in flight (no duplicate requests). */
  submit: (params: P) => Promise<void>;
  /** Re-submits the applied search after an error (the error state's Retry button). */
  retry: () => Promise<void>;
  /** Back to the initial state: aborts a running request and drops the applied search and results. Also the Cancel button. */
  clear: () => void;
}

export function useSearchQuery<P, R>(options: SearchQueryOptions<P, R>): SearchQuery<P, R> {
  const queryClient = useQueryClient();
  const applied = shallowRef<P | null>(null);
  const data = shallowRef<R | undefined>(undefined);
  const error = shallowRef<unknown>(null);
  const status = shallowRef<SearchStatus>('idle');
  const updatedAt = shallowRef<number | null>(null);
  const progress = shallowRef<LoadProgress | null>(null);
  let run = 0;
  let inFlight: QueryKey | null = null;

  function cancel(): void {
    run += 1;
    if (inFlight) void queryClient.cancelQueries({ queryKey: inFlight, exact: true });
    inFlight = null;
  }

  async function submit(params: P): Promise<void> {
    if (status.value === 'loading') return;
    const ticket = ++run;
    const key = options.key(params);
    applied.value = params;
    data.value = undefined;
    error.value = null;
    updatedAt.value = null;
    progress.value = null;
    status.value = 'loading';
    inFlight = key;
    const report = (p: LoadProgress): void => {
      if (ticket === run) progress.value = { loaded: p.loaded, total: p.total };
    };
    try {
      // staleTime 0: every Search asks the server, as the user expects; the cache only dedupes.
      const result = await queryClient.query({
        queryKey: key,
        queryFn: ({ signal }) => options.fetch(params, signal, report),
        staleTime: 0,
        // The page holds the result; the cache must not keep a large dataset alive after the page drops it.
        gcTime: 0,
        retry: 0,
      });
      if (ticket !== run) return;
      data.value = result;
      updatedAt.value = Date.now();
      status.value = 'success';
    } catch (e) {
      if (ticket !== run) return;
      error.value = e;
      status.value = 'error';
    } finally {
      if (ticket === run) {
        inFlight = null;
        progress.value = null;
      }
    }
  }

  async function retry(): Promise<void> {
    const params = applied.value;
    if (params === null || status.value !== 'error') return;
    await submit(params);
  }

  function clear(): void {
    cancel();
    applied.value = null;
    data.value = undefined;
    error.value = null;
    updatedAt.value = null;
    progress.value = null;
    status.value = 'idle';
  }

  if (options.scope) watch(options.scope, clear);
  if (getCurrentScope()) onScopeDispose(cancel);

  return {
    applied,
    data,
    error,
    status,
    isLoading: computed(() => status.value === 'loading'),
    progress,
    updatedAt,
    submit,
    retry,
    clear,
  };
}
