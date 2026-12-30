// Page state for the Sales Operation Dashboard tab, following ADR-014 (explicit Search):
//   filters    the form; editing it never requests anything.
//   applied    set only by Search; every widget reads it.
//   period, ovd  the period charts and Order Value Distribution searches, run with it.
//   summary    the Sales Summary search (only for roles that may see sales of the chosen Value Type).
// The URL keeps the last searched filters with legacy's keys; it refills the form and never loads data
// (legacy loads nothing on open either). See ../README.md.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { hasAccess, permissionValue } from '@/platform/rbac';
import { sameQuery } from '@/platform/url';
import { countryTimezone } from '@/platform/country';
import {
  businessUnitScope,
  isOfflineBusinessUnit,
  OFFLINE_STORE_PLATFORMS,
  type BusinessUnitOption,
} from '@/platform/country/business-units';
import { todayIn } from '@/platform/format/date-presets';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { fetchStores, storesQueryKey, type StoreOption } from '@/features/resources';
import {
  DATA_VISIBILITY_KEY,
  fetchGroupPlatforms,
  fetchOrderTypes,
  fetchPlatforms,
  fetchOvd,
  fetchPeriod,
  fetchSummary,
  ROLE_KEY,
  searchFilterOptions,
  type FilterOptionGroup,
  type PlatformOption,
  type OvdResponse,
  type PeriodResponse,
  type SummaryResponse,
} from '../api/sales-operation';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  type SodFilters,
  type SodParams,
  type ValueType,
} from '../model/filters';
import { filtersUsed, type FilterUsed } from '../model/filter-info';

export const MENU_NAME = 'b2c_sales_operation_dashboard';
const PAGE = { path: '/b2c-sociolla/sales-new', section: 'sales-operation-dashboard' };

/** One submitted search. */
export interface AppliedSod {
  /** Counts Searches: widgets that load on demand key their data by it, so every Search asks the server again. */
  id: number;
  filters: SodFilters;
  params: SodParams;
}

/** URL keys of widget state, not filters: a Search keeps them and the form ignores them. */
const WIDGET_KEYS = ['arr_duplicate_sales_contribution', 'groups', 'arr_active_toggle'];
const filterPart = (query: LocationQuery): LocationQuery =>
  Object.fromEntries(Object.entries(query).filter(([k]) => !WIDGET_KEYS.includes(k)));

export interface SalesOperation {
  canExport: ComputedRef<boolean>;
  country: ComputedRef<string>;
  timeZone: ComputedRef<string>;
  filters: Ref<SodFilters>;
  applied: Readonly<Ref<AppliedSod | null>>;
  filtersUsed: ComputedRef<FilterUsed[]>;
  filtersChanged: ComputedRef<boolean>;
  /** The role may see sales of this Value Type (`data-visibility` `read-sales-<type>`). */
  canSeeSales: (valueType: ValueType) => boolean;
  internalBrandOnly: ComputedRef<boolean>;
  businessUnits: ComputedRef<BusinessUnitOption[]>;
  businessUnitLabel: (code: string) => string;
  /** Platforms the chosen business unit can have (legacy `platforms` computed). */
  platformsFor: (businessUnit: string) => string[];
  platforms: UseQueryReturnType<PlatformOption[], Error>;
  stores: UseQueryReturnType<StoreOption[], Error>;
  orderTypes: UseQueryReturnType<string[], Error>;
  groupPlatforms: UseQueryReturnType<string[], Error>;
  /** Filter Option search: the keyword (2+ characters searches). */
  optionKeyword: Readonly<Ref<string>>;
  searchOptions: (keyword: string) => void;
  optionResults: UseQueryReturnType<FilterOptionGroup[], Error>;
  summary: SearchQuery<AppliedSod, SummaryResponse>;
  period: SearchQuery<AppliedSod, PeriodResponse>;
  ovd: SearchQuery<AppliedSod, OvdResponse>;
  /** Asks for Order Value Distribution again with the searched filters (after an OVD matrix change). */
  reloadOvd: () => Promise<void>;
  searching: ComputedRef<boolean>;
  updatedAt: ComputedRef<number | null>;
  submit: () => Promise<void>;
  reset: () => Promise<void>;
}

export function useSalesOperation(): SalesOperation {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();

  const can = (action: string, roleKey = ROLE_KEY): boolean => hasAccess(session.state.session, roleKey, action);
  const canExport = computed(() => can('export-data'));
  const country = computed(() => session.state.activeCountry ?? 'id');
  const timeZone = computed(() => countryTimezone(country.value));
  const internalBrandOnly = computed(() => can('is-internal-brand', DATA_VISIBILITY_KEY));
  const canSeeSales = (valueType: ValueType): boolean => can(`read-sales-${valueType}`, DATA_VISIBILITY_KEY);

  const buScope = computed(() =>
    businessUnitScope(permissionValue(session.state.session, DATA_VISIBILITY_KEY, 'business-unit'), {
      country: country.value,
      ...PAGE,
    }),
  );
  const businessUnits = computed(() => buScope.value.filter);
  const businessUnitLabel = (code: string): string => businessUnits.value.find((o) => o.value === code)?.label ?? code;

  const defaults = (): SodFilters =>
    defaultFilters({
      today: todayIn(timeZone.value),
      country: country.value,
      businessUnit: buScope.value.perm,
      internalBrandOnly: internalBrandOnly.value,
    });
  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    return typeof code === 'string' && code ? { country_code: code } : {};
  };
  const urlForm = (f: SodFilters) => ({ ...baseQuery(), ...filtersToQuery(f) });
  const fromUrl = (query: LocationQuery): SodFilters => filtersFromQuery(query, defaults(), internalBrandOnly.value);

  const filters = ref<SodFilters>(fromUrl(route.query));
  // Only the filter keys refill the form: a widget writing its own state to the URL keeps unsearched edits.
  watch(
    () => [JSON.stringify(filterPart(route.query)), country.value] as const,
    () => {
      const query = filterPart(route.query);
      if (sameQuery(urlForm(filters.value), query)) return; // our own Search wrote it
      filters.value = fromUrl(query);
    },
  );
  let searchCount = 0;

  const http = () => session.http();
  const summary = useSearchQuery<AppliedSod, SummaryResponse>({
    key: (a) => ['b2c-sales', 'sod', 'summary', country.value, a.params],
    fetch: (a, signal) => fetchSummary(http(), a.params, signal),
    // Results for another country are not shown; the page returns to its initial state.
    scope: () => [country.value],
  });

  const period = useSearchQuery<AppliedSod, PeriodResponse>({
    key: (a) => ['b2c-sales', 'sod', 'period', country.value, a.params],
    fetch: (a, signal) => fetchPeriod(http(), a.params, signal),
    scope: () => [country.value],
  });
  const ovd = useSearchQuery<AppliedSod, OvdResponse>({
    key: (a) => ['b2c-sales', 'sod', 'ovd', country.value, a.params],
    fetch: (a, signal) => fetchOvd(http(), a.params, signal),
    scope: () => [country.value],
  });
  const searches = [summary, period, ovd];

  const appliedRef = ref<AppliedSod | null>(null);
  watch(country, () => {
    appliedRef.value = null;
  });
  const applied = computed(() => appliedRef.value);
  const searching = computed(() => searches.some((q) => q.isLoading.value));
  // "Results from": when the last widget answered.
  const updatedAt = computed(() => {
    if (searching.value) return null;
    const times = searches.map((q) => q.updatedAt.value).filter((t): t is number => t !== null);
    return times.length ? Math.max(...times) : null;
  });
  const used = computed(() => (appliedRef.value ? filtersUsed(appliedRef.value.filters, businessUnitLabel) : []));
  const filtersChanged = computed(() => {
    const a = appliedRef.value;
    return a !== null && JSON.stringify(requestParams(filters.value)) !== JSON.stringify(a.params);
  });

  // Option lists, shared with other pages, fetched once per country.
  const option = <T>(key: () => readonly unknown[], fetch: (signal: AbortSignal) => Promise<T[]>) =>
    useQuery({
      queryKey: computed(key),
      queryFn: ({ signal }) => fetch(signal),
      enabled: computed(() => can('read')),
      staleTime: Infinity,
    });
  const platforms = option(
    () => ['resources', 'platforms', country.value],
    (s) => fetchPlatforms(http(), s),
  );
  const stores = option(
    () => storesQueryKey(country.value),
    (s) => fetchStores(http(), s),
  );
  const orderTypes = option(
    () => ['resources', 'b2c-order-types', country.value],
    (s) => fetchOrderTypes(http(), s),
  );
  const groupPlatforms = option(
    () => ['resources', 'group-platforms', country.value],
    (s) => fetchGroupPlatforms(http(), s),
  );

  /** Legacy: an offline unit (except Lilla Offline) lists only offline-store platforms, an online one the rest. */
  function platformsFor(businessUnit: string): string[] {
    const all = (platforms.data.value ?? []).map((p) => p.order_platform);
    if (isOfflineBusinessUnit(businessUnit) && businessUnit !== 'LILLA_OFFLINE')
      return all.filter((p) => OFFLINE_STORE_PLATFORMS.includes(p));
    if (businessUnit && !isOfflineBusinessUnit(businessUnit))
      return all.filter((p) => !OFFLINE_STORE_PLATFORMS.includes(p));
    return all;
  }

  const optionKeyword = ref('');
  const optionResults = useQuery({
    queryKey: computed(() => ['b2c-sales', 'sod', 'filter-options', country.value, optionKeyword.value.trim()]),
    queryFn: ({ signal }) => searchFilterOptions(http(), optionKeyword.value.trim(), signal),
    enabled: computed(() => optionKeyword.value.trim().length >= 2),
    staleTime: 5 * 60_000,
  });

  async function submit(): Promise<void> {
    if (searching.value) return;
    const f = filters.value;
    const next: AppliedSod = { id: ++searchCount, filters: f, params: requestParams(f) };
    const kept = Object.fromEntries(Object.entries(route.query).filter(([k]) => WIDGET_KEYS.includes(k)));
    const query = { ...urlForm(f), ...kept };
    if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
    appliedRef.value = next;
    if (!canSeeSales(f.valueType)) summary.clear();
    // Each widget loads on its own; a slow one never holds the others back.
    await Promise.all([
      ...(canSeeSales(f.valueType) ? [summary.submit(next)] : []),
      period.submit(next),
      ovd.submit(next),
    ]);
  }

  async function reset(): Promise<void> {
    filters.value = defaults();
    appliedRef.value = null;
    for (const q of searches) q.clear();
    await router.replace({ path: route.path, query: { ...baseQuery(), section: PAGE.section } });
  }

  return {
    canExport,
    country,
    timeZone,
    filters,
    applied,
    filtersUsed: used,
    filtersChanged,
    canSeeSales,
    internalBrandOnly,
    businessUnits,
    businessUnitLabel,
    platformsFor,
    platforms,
    stores,
    orderTypes,
    groupPlatforms,
    optionKeyword,
    searchOptions: (keyword: string) => {
      optionKeyword.value = keyword;
    },
    optionResults,
    summary,
    period,
    ovd,
    reloadOvd: async () => {
      const a = ovd.applied.value;
      if (a) await ovd.submit(a);
    },
    searching,
    updatedAt,
    submit,
    reset,
  };
}
