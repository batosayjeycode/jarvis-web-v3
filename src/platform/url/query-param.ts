// URL state (roadmap: filters, tabs and paging live in the query string so links and refresh keep
// them). A writable computed over one query parameter; writes use router.replace and keep every
// other parameter and its order.
import { computed, type WritableComputedRef } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';

export interface QueryParamOptions<T extends string> {
  /** Value when the parameter is absent or not allowed. Writing it removes the parameter. */
  fallback: T;
  /** Allowed values; anything else reads as the fallback. */
  allowed?: readonly T[];
}

/** The parameter's value (first one if repeated), or the fallback. Pure: also used by tests. */
export function readQueryParam<T extends string>(query: LocationQuery, key: string, opts: QueryParamOptions<T>): T {
  const raw = query[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || value === '') return opts.fallback;
  if (opts.allowed && !(opts.allowed as readonly string[]).includes(value)) return opts.fallback;
  return value as T;
}

/** The query with `key` set (in place, order kept) or removed when it equals the fallback. */
export function writeQueryParam(query: LocationQuery, key: string, value: string, fallback: string): LocationQuery {
  if (value === fallback) {
    const { [key]: _removed, ...rest } = query;
    return rest;
  }
  return { ...query, [key]: value };
}

export function useQueryParam<T extends string>(key: string, opts: QueryParamOptions<T>): WritableComputedRef<T> {
  const route = useRoute();
  const router = useRouter();
  return computed({
    get: () => readQueryParam(route.query, key, opts),
    set: (value: T) => {
      void router.replace({ query: writeQueryParam(route.query, key, value, opts.fallback) });
    },
  });
}
