// Page state for B2C Product Wishlist, following ADR-014 (explicit Search) and ADR-015 (load-all windows):
//   filterState (`filters`)        the form; editing it never requests anything.
//   applied     (`search.applied`) set only by Search.
//   mainData    (`search.data`)    every matching record, loaded on Search in 10,000-row windows.
// `table` pages, sorts and exports in memory: no request after Search. The URL keeps the last searched
// filters (legacy keys); it refills the form and never loads data. See ../README.md.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { checkFreshAccess, hasAccess } from '@/platform/rbac';
import { sameQuery } from '@/platform/url';
import { countryTimezone } from '@/platform/country';
import { todayIn } from '@/platform/format/date-presets';
import { downloadCsv } from '@/platform/export';
import { ProgressiveDataset, useProgressiveTable, type ProgressiveTable } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { ROLE_KEY, wishlistSource } from '../api/wishlist';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  type WishlistFilters,
  type WishlistParams,
} from '../model/filters';
import { exportRows, sortValue, type WishlistRow } from '../model/rows';

export const MENU_NAME = 'b2c_product_wishlist';

/** One submitted search. */
export interface AppliedWishlist {
  filters: WishlistFilters;
  params: WishlistParams;
}

export interface ProductWishlist {
  /** Shows a short notice to the user (a toast). */
  notify: (message: string) => void;
  canRead: ComputedRef<boolean>;
  canExport: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  /** IANA zone the period presets resolve in (the active country's). */
  timeZone: ComputedRef<string>;
  /** filterState: the form's values. Editing them sends nothing. */
  filters: Ref<WishlistFilters>;
  search: SearchQuery<AppliedWishlist, ProgressiveDataset<WishlistRow>>;
  /** The form differs from the search the results belong to. */
  filtersChanged: ComputedRef<boolean>;
  table: ProgressiveTable<WishlistRow>;
  exporting: Ref<boolean>;
  /** The Search button. */
  submit: () => Promise<void>;
  reset: () => Promise<void>;
  exportCsv: () => Promise<void>;
}

export function useProductWishlist(): ProductWishlist {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();

  const can = (action: string, roleKey = ROLE_KEY): boolean => hasAccess(session.state.session, roleKey, action);
  const canRead = computed(() => can('read'));
  const canExport = computed(() => can('export-data'));
  const canConfigure = computed(() => can('read', 'general-config.user-roles'));
  const country = computed(() => session.state.activeCountry ?? 'id');
  const timeZone = computed(() => countryTimezone(country.value));

  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    return typeof code === 'string' && code ? { country_code: code } : {};
  };
  const urlForm = (f: WishlistFilters): Record<string, string> => ({ ...baseQuery(), ...filtersToQuery(f) });
  const fromUrl = (query: LocationQuery): WishlistFilters =>
    filtersFromQuery(query, defaultFilters(todayIn(timeZone.value)));

  // filterState starts from the URL (the last searched filters) or the defaults. A URL or country change made
  // elsewhere refills the form; it never loads data.
  const filters = ref<WishlistFilters>(fromUrl(route.query));
  watch(
    () => [route.query, country.value] as const,
    ([query]) => {
      if (sameQuery(urlForm(filters.value), query)) return; // our own Search wrote it
      filters.value = fromUrl(query);
    },
  );

  // Search loads every window, one after another (progress, Cancel); afterwards nothing is requested.
  const search = useSearchQuery<AppliedWishlist, ProgressiveDataset<WishlistRow>>({
    key: (a) => ['b2c', 'product-wishlist', country.value, a.params],
    fetch: async (a, signal, report) => {
      const dataset = await ProgressiveDataset.open(
        wishlistSource(session.http(), a.params),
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

  const table = useProgressiveTable<WishlistRow>(search.data, { valueFor: sortValue });

  const filtersChanged = computed(() => {
    const applied = search.applied.value;
    return applied !== null && !sameQuery(filtersToQuery(applied.filters), filtersToQuery(filters.value));
  });

  let submitting = false;
  async function submit(): Promise<void> {
    if (submitting || search.isLoading.value) return;
    submitting = true;
    try {
      const snapshot: WishlistFilters = { ...filters.value };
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

  const exporting = ref(false);
  async function exportCsv(): Promise<void> {
    if (!search.applied.value || exporting.value || search.isLoading.value) return;
    exporting.value = true;
    try {
      if (!(await checkFreshAccess(session.http(), ROLE_KEY))) {
        session.toastError('You no longer have permission to export this data.');
        return;
      }
      downloadCsv(exportRows(await table.allRows()), 'Product wishlist');
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        session.toastError(e instanceof Error ? e.message : 'The export failed.');
      }
    } finally {
      exporting.value = false;
    }
  }

  return {
    notify: (message: string) => {
      session.toastError(message);
    },
    canRead,
    canExport,
    canConfigure,
    timeZone,
    filters,
    search,
    filtersChanged,
    table,
    exporting,
    submit,
    reset,
    exportCsv,
  };
}
