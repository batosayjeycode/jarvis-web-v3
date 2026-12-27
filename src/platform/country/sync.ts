// Active country ⇄ URL — legacy parity with bradcrumb.vue `onSelectOptionCountry` and
// `syncCountryCode` (spec 04 §1).

export type QueryRecord = Readonly<Record<string, unknown>>;

/**
 * An explicit switch keeps only `country_code`, `section` and `id`: filters, paging and sort reset
 * to the page defaults because options differ per country. (Legacy then reloads the page; v3
 * purges country-scoped caches instead, per the spec 04 v3 contract.)
 */
export function countrySwitchQuery(code: string, query: QueryRecord): Record<string, string> {
  const next: Record<string, string> = { country_code: code };
  if (typeof query['section'] === 'string' && query['section']) next['section'] = query['section'];
  if (typeof query['id'] === 'string' && query['id']) next['id'] = query['id'];
  return next;
}

export type CountrySync =
  { kind: 'adopt'; country: string } | { kind: 'rewrite'; query: Record<string, unknown> } | { kind: 'none' };

/**
 * URL country permitted and different → adopt it. Otherwise, when the URL does not show the active
 * country → rewrite the query with `country_code` as the FIRST parameter.
 */
export function syncCountry(
  query: QueryRecord,
  activeCountry: string | null,
  permitted: readonly string[],
): CountrySync {
  const routeCountry = typeof query['country_code'] === 'string' ? query['country_code'] : undefined;
  if (routeCountry && routeCountry !== activeCountry && permitted.includes(routeCountry)) {
    return { kind: 'adopt', country: routeCountry };
  }
  if (activeCountry && routeCountry !== activeCountry) {
    const { country_code: _old, ...rest } = query;
    return { kind: 'rewrite', query: { country_code: activeCountry, ...rest } };
  }
  return { kind: 'none' };
}
