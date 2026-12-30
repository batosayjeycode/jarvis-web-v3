// The filter form of one tab, kept in the URL (ADR-014): the URL refills the form; only Search loads data.
// The URL keeps `country_code` and the tab's `section` beside the legacy filter keys.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { countryTimezone } from '@/platform/country';
import { sameQuery } from '@/platform/url';
import {
  emptyValues,
  filterOf,
  invalidReason,
  valuesFromQuery,
  valuesToQuery,
  type FilterField,
  type FilterValues,
} from '../model/filters';

export interface TabFilters {
  values: Ref<FilterValues>;
  timeZone: ComputedRef<string>;
  country: ComputedRef<string>;
  /** Writes the values to the URL (replace: a search is not a page in the history) and returns the API filter, or null (shown as a toast) when a value is invalid. */
  apply: () => Promise<{ values: FilterValues; filter: string } | null>;
  /** Clears the form and the URL filters. */
  clear: () => Promise<void>;
}

export function useTabFilters(fields: readonly FilterField[], section: string): TabFilters {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();
  const country = computed(() => session.state.activeCountry ?? 'id');
  const timeZone = computed(() => countryTimezone(country.value));

  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    return {
      ...(typeof code === 'string' && code ? { country_code: code } : {}),
      ...(section ? { section } : {}),
    };
  };
  const urlForm = (v: FilterValues) => ({ ...baseQuery(), ...valuesToQuery(v) });

  const values = ref<FilterValues>(valuesFromQuery(fields, route.query));
  watch(
    () => route.query,
    (query) => {
      if (sameQuery(urlForm(values.value), query)) return; // our own Search wrote it
      values.value = valuesFromQuery(fields, query);
    },
  );

  async function apply(): Promise<{ values: FilterValues; filter: string } | null> {
    const snapshot: FilterValues = { ...values.value };
    const reason = invalidReason(fields, snapshot);
    if (reason) {
      session.toastError(reason);
      return null;
    }
    const query = urlForm(snapshot);
    if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
    return { values: snapshot, filter: JSON.stringify(filterOf(fields, snapshot, timeZone.value)) };
  }

  async function clear(): Promise<void> {
    values.value = emptyValues(fields);
    await router.replace({ path: route.path, query: baseQuery() });
  }

  return { values, timeZone, country, apply, clear };
}
