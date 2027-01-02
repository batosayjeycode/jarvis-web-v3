// Page state for the Contribution Dashboard, following ADR-014 (explicit Search):
//   filterState  (`filters`)  — what the form shows; editing it never requests anything.
//   applied      (`search.applied`) — set only by Search.
//   mainData     (`search.data`) — the result of `applied`.
// The URL persists the last searched filters (legacy format) so a reload or a shared link refills the
// form, but it never starts a request. Option lists (stores, brands) are supporting data and load on
// their own. The sort is local (client-side, like legacy). See ../README.md.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { sameQuery } from '@/platform/url';
import { countryTimezone } from '@/platform/country';
import { todayIn } from '@/platform/format/date-presets';
import { createRowSearch } from '@/platform/data';
import type { ExportPlan } from '@/platform/export';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { brandsQueryKey, fetchBrands, fetchStores, storesQueryKey, type StoreOption } from '@/features/resources';
import { fetchContribution } from '../api/contribution';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  type BrandRef,
  type ContributionFilters,
  type ContributionParams,
} from '../model/filters';
import {
  buildTable,
  exportRows,
  sortRows,
  type ContributionResponse,
  type ContributionRow,
  type ContributionTable,
  type TableSort,
} from '../model/table';
import { activeTab, permittedTabs, type ContributionSection, type ContributionTab } from '../model/tabs';

/** One submitted search: what was asked, for which tab, with which request. */
export interface AppliedContribution {
  tab: ContributionTab;
  filters: ContributionFilters;
  params: ContributionParams;
}

export interface ContributionDashboard {
  tabs: ComputedRef<ContributionTab[]>;
  tab: ComputedRef<ContributionTab | undefined>;
  /** filterState: the form's current values. Editing them sends nothing. */
  filters: Ref<ContributionFilters | null>;
  search: SearchQuery<AppliedContribution, ContributionResponse>;
  /** The form differs from the search the results belong to. */
  filtersChanged: ComputedRef<boolean>;
  table: ComputedRef<ContributionTable | null>;
  rows: ComputedRef<ContributionRow[]>;
  /** Stores matching `keyword`, then the Grand Total row. */
  matchingRows: ComputedRef<ContributionRow[]>;
  storeCount: ComputedRef<number>;
  matchingCount: ComputedRef<number>;
  keyword: Ref<string>;
  sort: Ref<TableSort | null>;
  stores: UseQueryReturnType<StoreOption[], Error>;
  brands: UseQueryReturnType<BrandRef[], Error>;
  timeZone: ComputedRef<string>;
  canExport: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  /** How this menu exports (null until there is something to export). */
  exportPlan: ComputedRef<ExportPlan | null>;
  /** The Search button. */
  submit: () => Promise<void>;
  reset: () => Promise<void>;
  changeTab: (section: ContributionSection) => Promise<void>;
}

export function useContributionDashboard(): ContributionDashboard {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();

  const can = (roleKey: string, action: string): boolean => hasAccess(session.state.session, roleKey, action);
  const tabs = computed(() => permittedTabs((key) => can(key, 'read')));
  const tab = computed(() => activeTab(tabs.value, route.query.section));
  const country = computed(() => session.state.activeCountry ?? '');
  const timeZone = computed(() => countryTimezone(country.value));

  const fromUrl = (query: LocationQuery): ContributionFilters | null =>
    tab.value ? filtersFromQuery(query, defaultFilters(tab.value, todayIn(timeZone.value))) : null;

  // filterState starts from the URL (the last searched filters) or the tab defaults. A URL change
  // made elsewhere (link, country switch, back/forward) refills the form; it never loads data.
  const filters = ref<ContributionFilters | null>(fromUrl(route.query));
  // Filters compare by their URL form: the URL is lossy (an empty Top comes back as the default).
  const urlForm = (f: ContributionFilters, t: ContributionTab): Record<string, string> => ({
    ...baseQuery(t.section),
    ...filtersToQuery(f, t),
  });
  watch(
    () => [route.query, tab.value?.section] as const,
    () => {
      const f = filters.value;
      const t = tab.value;
      if (f && t && sameQuery(urlForm(f, t), route.query)) return; // our own Search wrote it
      filters.value = fromUrl(route.query);
    },
  );

  const search = useSearchQuery<AppliedContribution, ContributionResponse>({
    key: (a) => ['sinclair', 'contribution', country.value, a.tab.section, a.params],
    fetch: (a, signal) => fetchContribution(session.http(), a.tab, a.params, signal),
    // Results for another tab or country are not shown; the view returns to its initial state.
    scope: () => [country.value, tab.value?.section],
  });

  // Option lists: supporting data, fetched once per country and kept for the session (legacy resourcesV2).
  const stores = useQuery({
    queryKey: computed(() => storesQueryKey(country.value)),
    queryFn: ({ signal }) => fetchStores(session.http(), signal),
    enabled: computed(() => tab.value !== undefined),
    staleTime: Infinity,
  });
  const brands = useQuery({
    queryKey: computed(() => brandsQueryKey(country.value)),
    queryFn: ({ signal }) => fetchBrands(session.http(), signal),
    enabled: computed(() => tab.value?.section === 'brand'),
    staleTime: Infinity,
  });

  const sort = ref<TableSort | null>(null);
  /** Keyword search over the loaded stores (never a request); the Grand Total row always stays. */
  const keyword = ref('');
  watch(search.applied, () => {
    sort.value = null;
  });

  const filtersChanged = computed(() => {
    const applied = search.applied.value;
    if (applied === null || filters.value === null) return false;
    return !sameQuery(filtersToQuery(applied.filters, applied.tab), filtersToQuery(filters.value, applied.tab));
  });
  const table = computed(() => (search.data.value ? buildTable(search.data.value) : null));
  const rows = computed(() => (table.value ? sortRows(table.value.rows, sort.value) : []));
  const rowSearch = createRowSearch<ContributionRow>((r) => Object.values(r.cells).map((c) => c.value));
  const storeCount = computed(() => rows.value.filter((r) => !r.grandTotal).length);
  const matchingRows = computed(() => {
    const stores = rowSearch(
      rows.value.filter((r) => !r.grandTotal),
      keyword.value,
    );
    return [...stores, ...rows.value.filter((r) => r.grandTotal)];
  });
  const matchingCount = computed(() => matchingRows.value.filter((r) => !r.grandTotal).length);

  function baseQuery(section?: ContributionSection): Record<string, string> {
    const q: Record<string, string> = {};
    const code = route.query.country_code;
    if (typeof code === 'string' && code) q.country_code = code;
    const s = section ?? tab.value?.section;
    if (s) q.section = s;
    return q;
  }

  let submitting = false;
  async function submit(): Promise<void> {
    const t = tab.value;
    const f = filters.value;
    if (!t || !f || submitting || search.isLoading.value) return;
    submitting = true;
    try {
      await submitSearch(t, f);
    } finally {
      submitting = false;
    }
  }

  async function submitSearch(t: ContributionTab, f: ContributionFilters): Promise<void> {
    // A plain copy: the applied search must not change when the form is edited afterwards.
    const snapshot = JSON.parse(JSON.stringify(f)) as ContributionFilters; // filters are plain JSON
    const query = urlForm(snapshot, t);
    // Persist the searched filters (replace: a search is not a page in the history).
    if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
    await search.submit({ tab: t, filters: snapshot, params: requestParams(snapshot, t) });
  }

  async function reset(): Promise<void> {
    search.clear();
    await router.replace({ path: route.path, query: baseQuery() });
    filters.value = fromUrl(route.query);
  }

  async function changeTab(section: ContributionSection): Promise<void> {
    if (section === tab.value?.section) return;
    await router.push({ path: route.path, query: baseQuery(section) });
  }

  const canExport = computed(() => (tab.value ? can(tab.value.roleKey, 'export-data') : false));
  const canConfigure = computed(() => can('general-config.user-roles', 'read'));
  const exportPlan = computed<ExportPlan | null>(() => {
    const applied = search.applied.value;
    if (!applied) return null;
    const rows = (): ReturnType<typeof exportRows> => exportRows(search.data.value ?? null, sort.value);
    return {
      fileName: `Contribution Dashboard - ${applied.tab.section}`,
      roleKey: applied.tab.roleKey,
      // Legacy (contribution-dashboard.vue) builds this CSV in the browser (tableExportCsv); no worker exists.
      formats: ['csv'],
      strategy: 'client',
      client: {
        rows,
        rowCount: () => Math.max(0, rows().length - 1),
      },
    };
  });

  return {
    tabs,
    tab,
    filters,
    search,
    filtersChanged,
    table,
    rows,
    matchingRows,
    storeCount,
    matchingCount,
    keyword,
    sort,
    stores,
    brands,
    timeZone,
    canExport,
    canConfigure,
    exportPlan,
    submit,
    reset,
    changeTab,
  };
}
