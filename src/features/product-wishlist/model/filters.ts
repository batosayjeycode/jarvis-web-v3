// Filter state, defaults, URL format and request params, reproducing legacy b2c-sociolla/product-wishlist.vue
// (`resetFilter`, `onSearch`). The URL keys are legacy's (start_date, end_date, keyword), so links work in both apps.

export interface WishlistFilters {
  /** Inclusive dates, `yyyy-MM-dd`. */
  start: string;
  end: string;
  keyword: string;
}

/** What the endpoint receives besides paging and sorting. */
export interface WishlistParams {
  start_date: string;
  end_date: string;
  keyword?: string;
}

/** Legacy `startDateMonth[0..1]`: the first of the current month to today, in the country's zone. */
export function defaultFilters(today: string): WishlistFilters {
  return { start: `${today.slice(0, 8)}01`, end: today, keyword: '' };
}

type Query = Readonly<Record<string, unknown>>;

const str = (v: unknown): string | undefined => {
  const first = Array.isArray(v) ? (v as unknown[])[0] : v;
  return typeof first === 'string' ? first : undefined;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: string | undefined): v is string =>
  v !== undefined && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** URL → filters. A period is taken only whole and in order (the API refuses an end before the start). */
export function filtersFromQuery(query: Query, defaults: WishlistFilters): WishlistFilters {
  const start = str(query.start_date);
  const end = str(query.end_date);
  const period = isDate(start) && isDate(end) && start <= end ? { start, end } : {};
  return { ...defaults, ...period, keyword: str(query.keyword) ?? defaults.keyword };
}

/** Filters → URL (legacy `pickBy(identity)`: an empty keyword is left out). */
export function filtersToQuery(f: WishlistFilters): Record<string, string> {
  const keyword = f.keyword.trim();
  return { start_date: f.start, end_date: f.end, ...(keyword ? { keyword } : {}) };
}

export function requestParams(f: WishlistFilters): WishlistParams {
  const keyword = f.keyword.trim();
  return { start_date: f.start, end_date: f.end, ...(keyword ? { keyword } : {}) };
}
