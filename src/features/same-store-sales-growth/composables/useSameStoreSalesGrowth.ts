// Page state for Same Store Sales Growth, following ADR-014 (explicit Search) and ADR-015 (progressive chunks):
//   filterState (`filters`)        the year range in the form; editing it never requests anything.
//   applied     (`search.applied`) set only by Search (years and request params).
//   mainData    (`search.data`)    every store of the applied years, loaded on Search in load-all windows.
// Column filters (`refine`), sort, paging and the export then run in memory. The URL keeps
// the last searched years (legacy keys); it refills the form and never loads data. See ../README.md.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { sameQuery } from '@/platform/url';
import { countryTimezone } from '@/platform/country';
import { todayIn } from '@/platform/format/date-presets';
import type { ExportPlan } from '@/platform/export';
import { ProgressiveDataset, useProgressiveTable, type ProgressiveTable } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { ENDPOINT, REQUEST_LIMIT, sssgSource } from '../api/sssg';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  isSearchable,
  requestParams,
  validateFilters,
  yearsOf,
  type FilterErrors,
  type SssgFilters,
  type SssgParams,
} from '../model/filters';
import { applyRefine, emptyRefine, isRefined, refineFromQuery, type SssgRefine } from '../model/refine';
import { sortValue, type SssgRow } from '../model/rows';

export const ROLE_KEY = 'sinclair.sssg-rules';
export const MENU_NAME = 'sinclair_same_store_sales_growth';

/** One submitted search. */
export interface AppliedSssg {
  filters: SssgFilters;
  years: number[];
  params: SssgParams;
}

export interface SameStoreSalesGrowth {
  /** Shows a short notice to the user (a toast). */
  notify: (message: string) => void;
  canRead: ComputedRef<boolean>;
  canExport: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  /** filterState: the year range in the form. Editing it sends nothing. */
  filters: Ref<SssgFilters>;
  /** Shown after a Search attempt with invalid years. */
  errors: Ref<FilterErrors>;
  search: SearchQuery<AppliedSssg, ProgressiveDataset<SssgRow>>;
  /** The form differs from the search the results belong to. */
  filtersChanged: ComputedRef<boolean>;
  /** Years of the applied search (one comp column each). */
  years: ComputedRef<number[]>;
  /** Column filters over the loaded rows. */
  refine: Ref<SssgRefine>;
  refined: ComputedRef<boolean>;
  table: ProgressiveTable<SssgRow>;
  /** How this menu exports (null until there is something to export). */
  exportPlan: ComputedRef<ExportPlan | null>;
  /** The Search button. */
  submit: () => Promise<void>;
  reset: () => Promise<void>;
  clearRefine: () => void;
}

export function useSameStoreSalesGrowth(): SameStoreSalesGrowth {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();

  const can = (action: string, roleKey = ROLE_KEY): boolean => hasAccess(session.state.session, roleKey, action);
  const canRead = computed(() => can('read'));
  const canExport = computed(() => can('export-data'));
  const canConfigure = computed(() => can('read', 'general-config.user-roles'));
  const country = computed(() => session.state.activeCountry ?? '');
  const timeZone = computed(() => countryTimezone(country.value));

  const fromUrl = (query: LocationQuery): SssgFilters =>
    filtersFromQuery(query, defaultFilters(todayIn(timeZone.value)));
  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    return typeof code === 'string' && code ? { country_code: code } : {};
  };
  const urlForm = (f: SssgFilters): Record<string, string> => ({ ...baseQuery(), ...filtersToQuery(f) });

  // filterState starts from the URL (the last searched years) or the defaults. A URL change made
  // elsewhere (link, back/forward) refills the form; it never loads data.
  const filters = ref<SssgFilters>(fromUrl(route.query));
  const errors = ref<FilterErrors>({});
  watch(
    () => route.query,
    (query) => {
      if (sameQuery(urlForm(filters.value), query)) return; // our own Search wrote it
      filters.value = fromUrl(query);
      errors.value = {};
    },
  );
  // Errors are shown after a Search attempt and clear as soon as the input is valid again.
  watch(filters, (f) => {
    if (Object.keys(errors.value).length) errors.value = validateFilters(f);
  });

  // Search loads every matching store (ADR-015, load-all windows): the first window and the total, then any
  // further windows with progress and Cancel. Afterwards paging, sorting, page size and column filters run
  // in memory and never request.
  const search = useSearchQuery<AppliedSssg, ProgressiveDataset<SssgRow>>({
    key: (a) => ['sinclair', 'sssg-rules', country.value, a.params],
    fetch: async (a, signal, report) => {
      const dataset = await ProgressiveDataset.open(
        sssgSource(session.http(), a.params, a.years),
        session.loadingStrategy().chunkSize,
        null,
        signal,
      );
      // Cancel or a new search also stops the window in flight.
      signal.addEventListener(
        'abort',
        () => {
          dataset.dispose();
        },
        { once: true },
      );
      await dataset.ensureAll(report, signal);
      return dataset;
    },
    // Results for another country are not shown; the page returns to its initial state.
    scope: () => [country.value],
  });

  const years = computed(() => search.applied.value?.years ?? []);
  const refine = ref<SssgRefine>(refineFromQuery(route.query));
  const refined = computed(() => isRefined(refine.value));
  // Column filters need every store: the table loads the remaining chunks first, then filters in memory.
  const filter = computed(() => {
    const r = refine.value;
    const y = years.value;
    return isRefined(r) ? (rows: readonly SssgRow[]) => applyRefine(rows, r, y) : null;
  });
  const table = useProgressiveTable<SssgRow>(search.data, { valueFor: sortValue, filter });

  const filtersChanged = computed(() => {
    const applied = search.applied.value;
    return applied !== null && !sameQuery(filtersToQuery(applied.filters), filtersToQuery(filters.value));
  });

  let submitting = false;
  async function submit(): Promise<void> {
    if (submitting || search.isLoading.value) return;
    const f = filters.value;
    errors.value = validateFilters(f);
    if (!isSearchable(f)) return;
    submitting = true;
    try {
      const snapshot: SssgFilters = { startYear: f.startYear.trim(), endYear: f.endYear.trim() };
      const query = urlForm(snapshot);
      // Persist the searched years (replace: a search is not a page in the history).
      if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
      await search.submit({ filters: snapshot, years: yearsOf(snapshot), params: requestParams(snapshot) });
    } finally {
      submitting = false;
    }
  }

  async function reset(): Promise<void> {
    search.clear();
    table.resetView(); // Display back to its default (legacy Reset drops `limit` from the URL)
    refine.value = emptyRefine();
    errors.value = {};
    await router.replace({ path: route.path, query: baseQuery() });
    filters.value = fromUrl(route.query);
  }

  function clearRefine(): void {
    refine.value = emptyRefine();
  }

  // Legacy exports SSSG as a background Excel file (worker v2-excel-sinclair-sssg-rules), every store of
  // the searched years; the in-memory column filters and sort only shape the screen, as in legacy.
  const exportPlan = computed<ExportPlan | null>(() => {
    const applied = search.applied.value;
    if (!applied) return null;
    return {
      fileName: 'SSSG Rule',
      roleKey: ROLE_KEY,
      formats: ['xlsx'],
      strategy: 'server',
      // FilterInput requires limit and skip on this route (export included); the worker query ignores them.
      server: { request: () => ({ url: ENDPOINT, params: { ...applied.params, limit: REQUEST_LIMIT, skip: 0 } }) },
    };
  });

  return {
    notify: (message: string) => {
      session.toastError(message);
    },
    canRead,
    canExport,
    canConfigure,
    filters,
    errors,
    search,
    filtersChanged,
    years,
    refine,
    refined,
    table,
    exportPlan,
    submit,
    reset,
    clearRefine,
  };
}
