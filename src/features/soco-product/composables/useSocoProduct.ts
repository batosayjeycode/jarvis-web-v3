// Page state for SOCO Product, following ADR-014 (explicit Search) and ADR-015 (progressive chunks):
//   filterState (`filters`)        the form; editing it never requests anything.
//   applied     (`search.applied`) set only by Search.
//   mainData    (`search.data`)    the search's chunked dataset: first chunk and total on Search.
// `table` loads further chunks only as pages, sorts or the export need them. The URL keeps the last searched filters
// (legacy keys); it refills the form and never loads data. See ../README.md.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { sameQuery } from '@/platform/url';
import type { ExportPlan } from '@/platform/export';
import { ProgressiveDataset, useProgressiveTable, type ProgressiveTable } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { ENDPOINT, ROLE_KEY, socoSource } from '../api/soco-product';
import {
  activeInOptions,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  type Option,
  type SocoFilters,
  type SocoParams,
} from '../model/filters';
import { sortValue, type SocoRow } from '../model/rows';

export const MENU_NAME = 'soco_product';

/** One submitted search. */
export interface AppliedSoco {
  filters: SocoFilters;
  params: SocoParams;
}

export interface SocoProduct {
  /** Shows a short notice to the user (a toast). */
  notify: (message: string) => void;
  canRead: ComputedRef<boolean>;
  canExport: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  /** filterState: the form's values. Editing them sends nothing. */
  filters: Ref<SocoFilters>;
  activeInOptions: ComputedRef<Option[]>;
  search: SearchQuery<AppliedSoco, ProgressiveDataset<SocoRow>>;
  /** The form differs from the search the results belong to. */
  filtersChanged: ComputedRef<boolean>;
  table: ProgressiveTable<SocoRow>;
  /** Pin the first five columns (legacy "Freeze", on by default). */
  frozen: Ref<boolean>;
  /** How this menu exports (null until there is something to export). */
  exportPlan: ComputedRef<ExportPlan | null>;
  /** The Search button. */
  submit: () => Promise<void>;
  reset: () => Promise<void>;
}

export function useSocoProduct(): SocoProduct {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();

  const can = (action: string, roleKey = ROLE_KEY): boolean => hasAccess(session.state.session, roleKey, action);
  const canRead = computed(() => can('read'));
  const canExport = computed(() => can('export-data'));
  const canConfigure = computed(() => can('read', 'general-config.user-roles'));
  const country = computed(() => session.state.activeCountry ?? 'id');

  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    return typeof code === 'string' && code ? { country_code: code } : {};
  };
  const urlForm = (f: SocoFilters): Record<string, string> => ({ ...baseQuery(), ...filtersToQuery(f, country.value) });
  const fromUrl = (query: LocationQuery): SocoFilters => filtersFromQuery(query, country.value);

  // filterState starts from the URL (the last searched filters) or the defaults. A URL or country change
  // made elsewhere refills the form (Active In options depend on the country); it never loads data.
  const filters = ref<SocoFilters>(fromUrl(route.query));
  watch(
    () => [route.query, country.value] as const,
    ([query]) => {
      if (sameQuery(urlForm(filters.value), query)) return; // our own Search wrote it
      filters.value = fromUrl(query);
    },
  );

  // Search loads the first chunk and the total (ADR-015); further chunks load as pages need them, and a
  // sort before everything is loaded is done by the server.
  const search = useSearchQuery<AppliedSoco, ProgressiveDataset<SocoRow>>({
    key: (a) => ['soco', 'product', country.value, a.params],
    fetch: (a, signal) =>
      ProgressiveDataset.open(socoSource(session.http(), a.params), session.loadingStrategy().chunkSize, null, signal),
    // Results for another country are not shown; the page returns to its initial state.
    scope: () => [country.value],
  });

  const table = useProgressiveTable<SocoRow>(search.data, { valueFor: sortValue });

  const filtersChanged = computed(() => {
    const applied = search.applied.value;
    return (
      applied !== null &&
      !sameQuery(filtersToQuery(applied.filters, country.value), filtersToQuery(filters.value, country.value))
    );
  });

  let submitting = false;
  async function submit(): Promise<void> {
    if (submitting || search.isLoading.value) return;
    submitting = true;
    try {
      // A plain copy: the applied search must not change when the form is edited afterwards.
      const f = filters.value;
      const snapshot: SocoFilters = {
        keywords: [...f.keywords],
        filterBy: f.filterBy,
        keywordFilter: [...f.keywordFilter],
        activeIn: [...f.activeIn],
      };
      const query = urlForm(snapshot);
      // Persist the searched filters (replace: a search is not a page in the history).
      if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
      await search.submit({ filters: snapshot, params: requestParams(snapshot) });
    } finally {
      submitting = false;
    }
  }

  async function reset(): Promise<void> {
    search.clear();
    table.resetView(); // Display back to its default (legacy Reset drops `limit` from the URL)
    await router.replace({ path: route.path, query: baseQuery() });
    filters.value = fromUrl(route.query);
  }

  // Legacy (soco/product.vue onDownloadCsv): a background CSV from the worker v2-soco-product-tags, with the
  // searched filters and the table's current sort (so the file has the on-screen order), no skip/limit.
  const exportPlan = computed<ExportPlan | null>(() => {
    const applied = search.applied.value;
    if (!applied) return null;
    return {
      fileName: 'Soco Product - dashboard',
      roleKey: ROLE_KEY,
      formats: ['csv'],
      server: {
        request: () => {
          const sort = table.sort.value;
          const order = sort ? { order_by: sort.key, order_by_type: sort.direction === 'desc' ? 'DESC' : 'ASC' } : {};
          return { url: ENDPOINT, params: { ...applied.params, ...order } };
        },
      },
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
    activeInOptions: computed(() => activeInOptions(country.value)),
    search,
    filtersChanged,
    table,
    frozen: ref(true),
    exportPlan,
    submit,
    reset,
  };
}
