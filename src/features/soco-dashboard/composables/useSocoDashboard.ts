// Page state for the SOCO Dashboard, following ADR-014 (explicit Search):
//   filterState (`filters`)  the form; editing it never requests anything.
//   applied                  set only by Search; every report shares it.
//   mainData                 five reports, each its own search, so each section shows (or fails, with its own
//                            Try again) as soon as its answer lands, as legacy's per-report loading did.
// The Top tables are loaded whole; sort, page and page size are local. The URL keeps the last searched filters
// (legacy keys); it refills the form and never loads data. See ../README.md.

import { computed, nextTick, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { checkFreshAccess, hasAccess } from '@/platform/rbac';
import { saveElementAsPdf } from '@/platform/export';
import { sameQuery } from '@/platform/url';
import { countryTimezone } from '@/platform/country';
import { todayIn } from '@/platform/format/date-presets';
import { useClientDataset, type ClientDataset } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import {
  acquisitionSourcesQueryKey,
  citiesQueryKey,
  fetchAcquisitionSources,
  fetchCities,
  fetchProvinces,
  provincesQueryKey,
  type PlaceOption,
} from '@/features/resources';
import { fetchNewsfeed, fetchProduct, fetchReview, fetchUser, fetchUserAllTime, ROLE_KEY } from '../api/dashboard';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  type SocoFilters,
  type SocoParams,
} from '../model/filters';
import {
  TOP_TABLES,
  topSortValue,
  type NewsfeedReport,
  type ProductReport,
  type ReviewReport,
  type TopKey,
  type TopRow,
  type UserAllTimeReport,
  type UserReport,
} from '../model/report';

export const MENU_NAME = 'soco_dashboard';
const NO_PERMISSION_MESSAGE = 'You no longer have permission to export this data.';

/** One submitted search. */
export interface AppliedSoco {
  filters: SocoFilters;
  params: SocoParams;
}

export interface SocoReports {
  newsfeed: SearchQuery<AppliedSoco, NewsfeedReport>;
  review: SearchQuery<AppliedSoco, ReviewReport>;
  userAllTime: SearchQuery<AppliedSoco, UserAllTimeReport>;
  user: SearchQuery<AppliedSoco, UserReport>;
  product: SearchQuery<AppliedSoco, ProductReport>;
}

export interface TopSection {
  key: TopKey;
  title: string;
  nameLabel: string;
  table: ClientDataset<TopRow>;
}

export interface SocoDashboard {
  notify: (message: string) => void;
  canRead: ComputedRef<boolean>;
  canExport: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  timeZone: ComputedRef<string>;
  /** filterState: the form's values. Editing them sends nothing. */
  filters: Ref<SocoFilters>;
  reports: SocoReports;
  /** The last submitted search (null before the first Search). */
  applied: ComputedRef<AppliedSoco | null>;
  /** Some report is still loading. */
  loading: ComputedRef<boolean>;
  /** When the last report of the search answered (null while any is loading, or before a search). */
  updatedAt: ComputedRef<number | null>;
  filtersChanged: ComputedRef<boolean>;
  cities: UseQueryReturnType<PlaceOption[], Error>;
  provinces: UseQueryReturnType<PlaceOption[], Error>;
  sources: UseQueryReturnType<string[], Error>;
  tops: TopSection[];
  submit: () => Promise<void>;
  reset: () => Promise<void>;
  /** PDF: a fresh export-data check, then `soco_dashboard.pdf` of the report area is downloaded (legacy). */
  exportingPdf: Ref<boolean>;
  exportPdf: (report: HTMLElement | null) => Promise<void>;
}

export function useSocoDashboard(): SocoDashboard {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();

  const can = (action: string, roleKey = ROLE_KEY): boolean => hasAccess(session.state.session, roleKey, action);
  const canRead = computed(() => can('read'));
  const canExport = computed(() => can('export-data'));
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
  const urlForm = (f: SocoFilters): Record<string, string | string[]> => ({ ...baseQuery(), ...filtersToQuery(f) });
  const fromUrl = (query: LocationQuery): SocoFilters =>
    filtersFromQuery(query, defaultFilters(todayIn(timeZone.value)));

  const filters = ref<SocoFilters>(fromUrl(route.query));
  watch(
    () => [route.query, country.value] as const,
    ([query]) => {
      if (sameQuery(urlForm(filters.value), query)) return; // our own Search wrote it
      filters.value = fromUrl(query);
    },
  );

  const http = () => session.http();
  const report = <R>(name: string, fetch: (p: SocoParams, signal: AbortSignal) => Promise<R>) =>
    useSearchQuery<AppliedSoco, R>({
      key: (a) => ['soco', 'dashboard', name, country.value, a.params],
      fetch: (a, signal) => fetch(a.params, signal),
      // Results for another country are not shown; the page returns to its initial state.
      scope: () => [country.value],
    });
  const reports: SocoReports = {
    newsfeed: report('newsfeed', (p, s) => fetchNewsfeed(http(), p, s)),
    review: report('review', (p, s) => fetchReview(http(), p, s)),
    userAllTime: report('user-alltime', (p, s) => fetchUserAllTime(http(), p, s)),
    user: report('user', (p, s) => fetchUser(http(), p, s)),
    product: report('product', (p, s) => fetchProduct(http(), p, s)),
  };
  const all = Object.values(reports) as SearchQuery<AppliedSoco, unknown>[];

  const applied = computed(() => reports.newsfeed.applied.value);
  const loading = computed(() => all.some((r) => r.isLoading.value));
  const updatedAt = computed(() => {
    if (loading.value) return null;
    const times = all.map((r) => r.updatedAt.value).filter((t): t is number => t !== null);
    return times.length ? Math.max(...times) : null;
  });

  const filtersChanged = computed(() => {
    const a = applied.value;
    return a !== null && JSON.stringify(requestParams(filters.value)) !== JSON.stringify(a.params);
  });

  // Supporting data, shared with other pages, fetched once per country.
  const option = <T>(key: () => readonly unknown[], fetch: (signal: AbortSignal) => Promise<T[]>) =>
    useQuery({
      queryKey: computed(key),
      queryFn: ({ signal }) => fetch(signal),
      enabled: canRead,
      staleTime: Infinity,
    });
  const cities = option(
    () => citiesQueryKey(country.value),
    (s) => fetchCities(http(), s),
  );
  const provinces = option(
    () => provincesQueryKey(country.value),
    (s) => fetchProvinces(http(), s),
  );
  const sources = option(
    () => acquisitionSourcesQueryKey(country.value),
    (s) => fetchAcquisitionSources(http(), s),
  );

  const tops: TopSection[] = TOP_TABLES.map((t) => ({
    ...t,
    table: useClientDataset<TopRow>(
      computed(() => reports.product.data.value?.[t.key]),
      { valueFor: topSortValue },
    ),
  }));
  // Legacy: a new search starts unsorted (the API's rank order) on page 1.
  watch(reports.product.applied, () => {
    for (const t of tops) t.table.resetView();
  });

  async function submit(): Promise<void> {
    if (loading.value) return;
    const f = filters.value;
    const next: AppliedSoco = { filters: f, params: requestParams(f) };
    const query = urlForm(f);
    if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
    await Promise.all(all.map((r) => r.submit(next)));
  }

  async function reset(): Promise<void> {
    filters.value = defaultFilters(todayIn(timeZone.value));
    for (const r of all) r.clear();
    await router.replace({ path: route.path, query: baseQuery() });
  }

  const exportingPdf = ref(false);
  async function exportPdf(report: HTMLElement | null): Promise<void> {
    if (exportingPdf.value || !report) return;
    exportingPdf.value = true;
    try {
      // The PDF is drawn in the browser, so no API call checks export-data: ask the server (legacy checkFreshAccess).
      if (!(await checkFreshAccess(http(), ROLE_KEY))) {
        notify(NO_PERMISSION_MESSAGE);
        return;
      }
      // `exportingPdf` puts the report in its PDF look (no pagers, the Jarvis link): let it render first.
      await nextTick();
      await new Promise((resolve) => setTimeout(resolve, 300));
      await saveElementAsPdf(report, 'soco_dashboard');
    } catch {
      notify('The PDF could not be created. Please try again.');
    } finally {
      exportingPdf.value = false;
    }
  }

  return {
    notify,
    canRead,
    canExport,
    canConfigure,
    timeZone,
    filters,
    reports,
    applied,
    loading,
    updatedAt,
    filtersChanged,
    cities,
    provinces,
    sources,
    tops,
    submit,
    reset,
    exportingPdf,
    exportPdf,
  };
}
