// Filter state, defaults, URL format and request params, reproducing legacy filter-form.vue +
// contribution-dashboard.vue `getFinalParam`. The URL format is legacy's, so links work in both apps.

import type { ContributionTab } from './tabs';

export type ValueType = 'gross' | 'valid' | 'net';
export type ValueMode = 'before_discount' | 'after_discount';

export const VALUE_TYPES: readonly { value: ValueType; label: string }[] = [
  { value: 'gross', label: 'Gross' },
  { value: 'valid', label: 'Valid' },
  { value: 'net', label: 'Net' },
];
export const VALUE_MODES: readonly { value: ValueMode; label: string }[] = [
  { value: 'before_discount', label: 'Before Discount' },
  { value: 'after_discount', label: 'After Discount' },
];

export interface StoreRef {
  id: number | string;
  id_store: string;
  store_name: string;
}
export interface BrandRef {
  id: number | string;
  brand: string;
}

export interface ContributionFilters {
  start: string;
  end: string;
  valueType: ValueType | '';
  valueMode: ValueMode | '';
  /** null = empty field. */
  top: number | null;
  stores: StoreRef[];
  /** Category tab: free-text category names. */
  categories: string[];
  /** Brand tab: selected brands. */
  brands: BrandRef[];
}

/** Legacy `moment().subtract(7, 'days')`: the window is 8 calendar days ending today. */
export function defaultFilters(tab: ContributionTab, today: string): ContributionFilters {
  return {
    start: shiftDays(today, -7),
    end: today,
    valueType: 'gross',
    valueMode: 'before_discount',
    top: tab.defaultTop,
    stores: [],
    categories: [],
    brands: [],
  };
}

/** `yyyy-MM-dd` ± days (calendar arithmetic, no time zone). */
export function shiftDays(date: string, days: number): string {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

type Query = Readonly<Record<string, unknown>>;

const str = (v: unknown): string | undefined => {
  const first = Array.isArray(v) ? (v as unknown[])[0] : v;
  return typeof first === 'string' && first !== '' ? first : undefined;
};

function jsonList(v: unknown): unknown[] {
  const s = str(v);
  if (s === undefined) return [];
  try {
    const parsed: unknown = JSON.parse(s);
    return Array.isArray(parsed) ? parsed : [s];
  } catch {
    return [s]; // legacy: a non-JSON value becomes a one-item list
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A search has been applied when the URL carries a period (legacy writes both dates on Search). */
export const hasAppliedSearch = (query: Query): boolean => DATE.test(str(query.start_date) ?? '');

/** URL → filters, over the tab defaults (legacy `onNavigationChange` + `onSetFilterSearch`). */
export function filtersFromQuery(query: Query, defaults: ContributionFilters): ContributionFilters {
  const start = str(query.start_date);
  const end = str(query.end_date);
  const top = str(query.top);
  const valueType = str(query.value_type);
  const valueMode = str(query.value_mode);
  return {
    start: start && DATE.test(start) ? start : defaults.start,
    end: end && DATE.test(end) ? end : defaults.end,
    valueType: VALUE_TYPES.some((t) => t.value === valueType) ? (valueType as ValueType) : defaults.valueType,
    valueMode: VALUE_MODES.some((m) => m.value === valueMode) ? (valueMode as ValueMode) : defaults.valueMode,
    top: top !== undefined && /^\d+$/.test(top) ? Number(top) : top === undefined ? defaults.top : null,
    stores: jsonList(query.stores).flatMap((s) =>
      isRecord(s) && typeof s.id_store === 'string'
        ? [
            {
              id: s.id as number | string,
              id_store: s.id_store,
              store_name: typeof s.store_name === 'string' ? s.store_name : s.id_store,
            },
          ]
        : [],
    ),
    categories: jsonList(query.categories).flatMap((c) => (typeof c === 'string' && c ? [c] : [])),
    brands: jsonList(query.brands).flatMap((b) =>
      isRecord(b) && typeof b.brand === 'string' ? [{ id: b.id as number | string, brand: b.brand }] : [],
    ),
  };
}

/** Filters → URL query (legacy `onSearch`): falsy values and empty lists are left out. */
export function filtersToQuery(filters: ContributionFilters, tab: ContributionTab): Record<string, string> {
  const q: Record<string, string> = { section: tab.section, start_date: filters.start, end_date: filters.end };
  if (filters.valueType) q.value_type = filters.valueType;
  if (filters.valueMode) q.value_mode = filters.valueMode;
  if (filters.top) q.top = String(filters.top);
  if (filters.stores.length)
    q.stores = JSON.stringify(filters.stores.map(({ id, id_store, store_name }) => ({ id, id_store, store_name })));
  if (tab.section === 'category' && filters.categories.length) q.categories = JSON.stringify(filters.categories);
  if (tab.section === 'brand' && filters.brands.length)
    q.brands = JSON.stringify(filters.brands.map(({ id, brand }) => ({ id, brand })));
  return q;
}

export interface ContributionParams {
  start_date: string;
  end_date: string;
  value_type?: ValueType;
  value_mode?: ValueMode;
  stores?: string[];
  keywords?: string[];
  tab: ContributionTab['apiTab'];
  limit: number;
  skip: 0;
}

/**
 * Filters → request params (legacy filter-form `params` + page `getFinalParam`). Top becomes `limit`;
 * with Top empty, legacy's paging default `limit=10` is sent. `skip=0` always survives.
 */
export function requestParams(filters: ContributionFilters, tab: ContributionTab): ContributionParams {
  const keywords = tab.section === 'category' ? filters.categories : filters.brands.map((b) => b.brand);
  return {
    start_date: filters.start,
    end_date: filters.end,
    ...(filters.valueType ? { value_type: filters.valueType } : {}),
    ...(filters.valueMode ? { value_mode: filters.valueMode } : {}),
    ...(filters.stores.length ? { stores: filters.stores.map((s) => s.id_store) } : {}),
    ...(keywords.length ? { keywords } : {}),
    tab: tab.apiTab,
    limit: filters.top || 10,
    skip: 0,
  };
}
