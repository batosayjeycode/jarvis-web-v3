// The form state every Google Service tab shares, following ADR-014 (explicit Search / Generate):
//   filters  the form; editing it never requests anything.
// The URL keeps the last searched filters in legacy's keys plus `section`, so a reload or a shared link
// refills the form; it never loads data. Until the property list loads, the form has no property, and then
// the first one is picked (legacy ga-data-filter) unless the URL named one.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { countryTimezone } from '@/platform/country';
import { todayIn } from '@/platform/format/date-presets';
import { sameQuery } from '@/platform/url';
import type { GaProperty, GaScope } from '../model/filters';

export interface GaFormOptions<F extends GaScope> {
  /** Legacy `section` of the tab ('' for none). */
  section: () => string;
  defaults: (today: string) => F;
  fromQuery: (query: LocationQuery, defaults: F) => F;
  toQuery: (f: F) => Record<string, string>;
  properties: Readonly<Ref<readonly GaProperty[] | undefined>>;
}

export interface GaForm<F extends GaScope> {
  filters: Ref<F>;
  timeZone: ComputedRef<string>;
  /** The URL a search with these filters writes. */
  urlForm: (f: F) => Record<string, string>;
  /** Writes the searched filters to the URL (replace: a search is not a page in the history). */
  persist: (f: F) => Promise<void>;
  /** Back to the defaults and a URL with only the tab (legacy Reset). */
  resetForm: () => Promise<void>;
  /** The two filters differ in their URL form. */
  differs: (a: F, b: F) => boolean;
}

export function useGaForm<F extends GaScope>(options: GaFormOptions<F>): GaForm<F> {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();
  const country = computed(() => session.state.activeCountry ?? 'id');
  const timeZone = computed(() => countryTimezone(country.value));

  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    const section = options.section();
    return {
      ...(typeof code === 'string' && code ? { country_code: code } : {}),
      ...(section ? { section } : {}),
    };
  };
  const urlForm = (f: F): Record<string, string> => ({ ...baseQuery(), ...options.toQuery(f) });
  const fromUrl = (query: LocationQuery): F => options.fromQuery(query, options.defaults(todayIn(timeZone.value)));

  const filters = ref(fromUrl(route.query)) as Ref<F>;
  watch(
    () => [route.query, country.value] as const,
    ([query]) => {
      if (sameQuery(urlForm(filters.value), query)) return; // our own Search wrote it
      filters.value = fromUrl(query);
    },
  );

  // The first property is the default once the list is in (legacy ga-data-filter `doFetchFilterData`).
  watch(
    [options.properties, () => filters.value.property] as const,
    ([list, property]) => {
      const first = list?.[0];
      if (!property && first) filters.value = { ...filters.value, property: { ...first } };
    },
    { immediate: true },
  );

  return {
    filters,
    timeZone,
    urlForm,
    persist: async (f) => {
      const query = urlForm(f);
      if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
    },
    resetForm: async () => {
      await router.replace({ path: route.path, query: baseQuery() });
      filters.value = fromUrl(route.query);
    },
    differs: (a, b) => !sameQuery(options.toQuery(a), options.toQuery(b)),
  };
}
