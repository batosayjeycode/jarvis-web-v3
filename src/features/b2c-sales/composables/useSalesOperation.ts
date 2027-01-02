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
import {
  fetchOrderTypes,
  fetchPlatforms,
  fetchStores,
  orderTypesQueryKey,
  platformsQueryKey,
  storesQueryKey,
  type PlatformOption,
  type StoreOption,
} from '@/features/resources';
import {
  DATA_VISIBILITY_KEY,
  fetchGroupPlatforms,
  fetchFootfall,
  fetchNps,
  fetchOvd,
  fetchPeriod,
  fetchSummary,
  ROLE_KEY,
  searchFilterOptions,
  type FilterOptionGroup,
  type FootfallResponse,
  type NpsResponse,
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
import { activeFromQuery, activeToQuery } from '../model/widgets';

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
  footfall: SearchQuery<AppliedSod, FootfallResponse>;
  nps: SearchQuery<AppliedSod, NpsResponse>;
  /** Footfall, NPS and Customer Satisfaction have data only for All or an offline business unit. */
  offlineData: ComputedRef<boolean>;
  /** Widget keys the tab shows (`arr_active_toggle`). */
  active: ComputedRef<ReadonlySet<string>>;
  setActive: (key: string, on: boolean) => Promise<void>;
  /** Sales Summary Group By (read from `?groups` on open, as legacy). */
  groupBy: Ref<string[]>;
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
  const footfall = useSearchQuery<AppliedSod, FootfallResponse>({
    key: (a) => ['b2c-sales', 'sod', 'footfall', country.value, a.params],
    fetch: (a, signal) => fetchFootfall(http(), a.params, signal),
    scope: () => [country.value],
  });
  const nps = useSearchQuery<AppliedSod, NpsResponse>({
    key: (a) => ['b2c-sales', 'sod', 'nps', country.value, a.params],
    fetch: (a, signal) => fetchNps(http(), a.params, signal),
    scope: () => [country.value],
  });
  const searches = [summary, period, ovd, footfall, nps];

  const active = computed<ReadonlySet<string>>(() => activeFromQuery(route.query['arr_active_toggle']));
  async function setActive(key: string, on: boolean): Promise<void> {
    const next = new Set(active.value);
    if (on) next.add(key);
    else next.delete(key);
    if (!next.size) return; // at least one widget stays on
    const value = activeToQuery(next);
    const query: LocationQuery = { ...route.query };
    if (value) query['arr_active_toggle'] = value;
    else delete query['arr_active_toggle'];
    await router.replace({ path: route.path, query });
  }
  const groups = route.query['groups'];
  const groupBy = ref<string[]>(
    (Array.isArray(groups) ? groups : [groups]).filter((v): v is string => typeof v === 'string' && v !== ''),
  );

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
    () => platformsQueryKey(country.value),
    (s) => fetchPlatforms(http(), s),
  );
  const stores = option(
    () => storesQueryKey(country.value),
    (s) => fetchStores(http(), s),
  );
  const orderTypes = option(
    () => orderTypesQueryKey(country.value),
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
    for (const q of searches) q.clear();
    await loadShown();
  }

  const offlineData = computed(() => {
    const bu = appliedRef.value?.filters.businessUnit ?? '';
    return bu === '' || isOfflineBusinessUnit(bu);
  });
  /** Which search each widget reads. Hidden widgets, and searches the role or business unit rules out, never run. */
  function wanted(): SearchQuery<AppliedSod, unknown>[] {
    const a = appliedRef.value;
    if (!a) return [];
    const on = (...keys: string[]): boolean => keys.some((k) => active.value.has(k));
    const out: SearchQuery<AppliedSod, unknown>[] = [];
    if (on('sales_summary', 'net_revenue_growth_achievement') && canSeeSales(a.filters.valueType)) out.push(summary);
    if (on('order_count', 'nmv', 'aut', 'aov', 'aur')) out.push(period);
    if (on('ovd')) out.push(ovd);
    if (offlineData.value && on('footfall')) out.push(footfall);
    if (offlineData.value && on('nps', 'customer_satisfaction')) out.push(nps);
    return out;
  }
  /** Loads every shown widget the current Search has not loaded yet (also after a widget is switched on). */
  async function loadShown(): Promise<void> {
    const a = appliedRef.value;
    if (!a) return;
    // Each widget loads on its own; a slow one never holds the others back.
    await Promise.all(
      wanted()
        .filter((q) => q.applied.value !== a)
        .map((q) => q.submit(a)),
    );
  }
  watch(active, () => void loadShown());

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
    footfall,
    nps,
    offlineData,
    active,
    setActive,
    groupBy,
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
