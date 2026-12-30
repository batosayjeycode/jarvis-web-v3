// Page state for All Sociolla > Search Report, following ADR-014 (explicit Search):
//   filterState (`filters`)  the form; editing it never requests anything (Top and Per included, as legacy).
//   applied                  set only by Search.
//   mainData                 one request: the top keywords and their searches per period.
// The table holds the whole top-N answer; sort, page and page size are local (legacy: no API re-hit). The URL
// keeps the last searched filters (legacy keys); it refills the form and never loads data. See ../README.md.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { sameQuery } from '@/platform/url';
import { countryTimezone } from '@/platform/country';
import { todayIn } from '@/platform/format/date-presets';
import { useClientDataset, type ClientDataset } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { fetchTrackerSources, trackerSourcesQueryKey } from '@/features/resources';
import { fetchSearchReport, ROLE_KEY } from '../api/report';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  topNProblem,
  type SearchFilters,
  type SearchParams,
} from '../model/filters';
import { keywordSortValue, type KeywordRow, type SearchReport } from '../model/report';

export const MENU_NAME = 'all_sociolla_search_report';

/** One submitted search. */
export interface AppliedSearch {
  filters: SearchFilters;
  params: SearchParams;
}

export interface SearchReportPage {
  notify: (message: string) => void;
  canRead: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  timeZone: ComputedRef<string>;
  /** filterState: the form's values. Editing them sends nothing. */
  filters: Ref<SearchFilters>;
  /** Top's message after a Search with an invalid Top (cleared when Top changes). */
  topError: Ref<string | null>;
  report: SearchQuery<AppliedSearch, SearchReport>;
  applied: ComputedRef<AppliedSearch | null>;
  filtersChanged: ComputedRef<boolean>;
  trackerSources: UseQueryReturnType<string[], Error>;
  table: ClientDataset<KeywordRow>;
  submit: () => Promise<void>;
  reset: () => Promise<void>;
}

export function useSearchReport(): SearchReportPage {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();

  const can = (action: string, roleKey = ROLE_KEY): boolean => hasAccess(session.state.session, roleKey, action);
  const canRead = computed(() => can('read'));
  const canConfigure = computed(() => can('read', 'general-config.user-roles'));
  const country = computed(() => session.state.activeCountry ?? 'id');
  const timeZone = computed(() => countryTimezone(country.value));
  const notify = (message: string): void => {
    session.toastError(message);
  };

  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    return typeof code === 'string' && code ? { country_code: code } : {};
  };
  const urlForm = (f: SearchFilters): Record<string, string | string[]> => ({ ...baseQuery(), ...filtersToQuery(f) });
  const fromUrl = (query: LocationQuery): SearchFilters =>
    filtersFromQuery(query, defaultFilters(todayIn(timeZone.value)));

  const filters = ref<SearchFilters>(fromUrl(route.query));
  watch(
    () => [route.query, country.value] as const,
    ([query]) => {
      if (sameQuery(urlForm(filters.value), query)) return; // our own Search wrote it
      filters.value = fromUrl(query);
    },
  );
  const topError = ref<string | null>(null);
  watch(
    () => filters.value.topN,
    () => {
      topError.value = null;
    },
  );

  const http = () => session.http();
  const report = useSearchQuery<AppliedSearch, SearchReport>({
    key: (a) => ['all-sociolla', 'search-report', country.value, a.params],
    fetch: (a, signal) => fetchSearchReport(http(), a.params, signal),
    // Results for another country are not shown; the page returns to its initial state.
    scope: () => [country.value],
  });
  const applied = computed(() => report.applied.value);

  const filtersChanged = computed(() => {
    const a = applied.value;
    if (a === null) return false;
    if (topNProblem(filters.value.topN) !== null) return true;
    return JSON.stringify(requestParams(filters.value)) !== JSON.stringify(a.params);
  });

  // Supporting data, shared with other pages, fetched once per country.
  const trackerSources = useQuery({
    queryKey: computed(() => trackerSourcesQueryKey(country.value)),
    queryFn: ({ signal }) => fetchTrackerSources(http(), signal),
    enabled: canRead,
    staleTime: Infinity,
  });

  const table = useClientDataset<KeywordRow>(
    computed(() => report.data.value?.rows),
    { valueFor: keywordSortValue },
  );
  // Legacy: a new search starts unsorted (the API's order) on page 1.
  watch(report.applied, () => {
    table.resetView();
  });

  async function submit(): Promise<void> {
    if (report.isLoading.value) return;
    const f = filters.value;
    const problem = topNProblem(f.topN);
    if (problem) {
      topError.value = problem;
      return;
    }
    const next: AppliedSearch = { filters: f, params: requestParams(f) };
    const query = urlForm(f);
    if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
    await report.submit(next);
  }

  async function reset(): Promise<void> {
    filters.value = defaultFilters(todayIn(timeZone.value));
    topError.value = null;
    report.clear();
    await router.replace({ path: route.path, query: baseQuery() });
  }

  return {
    notify,
    canRead,
    canConfigure,
    timeZone,
    filters,
    topError,
    report,
    applied,
    filtersChanged,
    trackerSources,
    table,
    submit,
    reset,
  };
}
