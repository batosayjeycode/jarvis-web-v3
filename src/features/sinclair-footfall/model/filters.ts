// Filter state, defaults, URL format and request params, reproducing legacy sinclair/footfall.vue (`resetFilter`,
// `onSearch`, `paramsFinal`). The URL keys are legacy's, so links work in both apps.

/** Legacy Period Type values; legacy "Daily" is the empty value, written here as `daily`. */
export type PeriodType = 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export const PERIOD_TYPES: readonly { value: PeriodType; label: string }[] = [
  { value: 'hourly', label: 'Hourly' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'custom', label: 'Compare' },
];

export interface FootfallStore {
  id_store: string;
  /** Legacy label `name (alias)`. */
  store_name: string;
  store_alias: string;
}

export interface FootfallFilters {
  /** Inclusive dates, `yyyy-MM-dd`. */
  start: string;
  end: string;
  period: PeriodType;
  /** Used only with `custom` (Compare). */
  compareStart: string;
  compareEnd: string;
  /** Empty = All Store. */
  stores: FootfallStore[];
}

/** What GET /v2/sinclair/footfall receives. */
export interface FootfallParams {
  start_date: string;
  end_date: string;
  action: 'all';
  all_store: 0 | 1;
  period?: Exclude<PeriodType, 'daily' | 'custom'>;
  stores?: string[];
  start_date_compare?: string;
  end_date_compare?: string;
}

/** `yyyy-MM-dd` ± days (calendar arithmetic, no time zone). */
export function shiftDays(date: string, days: number): string {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Legacy: the last 7 days (today − 7 … today), compared with the 7 days before (today − 14 … today − 7). */
export function defaultFilters(today: string): FootfallFilters {
  return {
    start: shiftDays(today, -7),
    end: today,
    period: 'daily',
    compareStart: shiftDays(today, -14),
    compareEnd: shiftDays(today, -7),
    stores: [],
  };
}

export const isCompare = (f: Pick<FootfallFilters, 'period'>): boolean => f.period === 'custom';

type Query = Readonly<Record<string, unknown>>;

const str = (v: unknown): string | undefined => {
  const first = Array.isArray(v) ? (v as unknown[])[0] : v;
  return typeof first === 'string' && first !== '' ? first : undefined;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: string | undefined): v is string =>
  v !== undefined && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const range = (start: string | undefined, end: string | undefined): { start: string; end: string } | null =>
  isDate(start) && isDate(end) && start <= end ? { start, end } : null;

function storesFromQuery(v: unknown): FootfallStore[] {
  const s = str(v);
  if (s === undefined) return [];
  try {
    const parsed: unknown = JSON.parse(s);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item: unknown) => {
      if (typeof item !== 'object' || item === null) return [];
      const r = item as Record<string, unknown>;
      if (typeof r.id_store !== 'string' || !r.id_store) return [];
      return [
        {
          id_store: r.id_store,
          store_name: typeof r.store_name === 'string' ? r.store_name : r.id_store,
          store_alias: typeof r.store_alias === 'string' ? r.store_alias : '',
        },
      ];
    });
  } catch {
    return [];
  }
}

/** URL → filters. A range is taken only whole and in order; an unknown period falls back to the default. */
export function filtersFromQuery(query: Query, defaults: FootfallFilters): FootfallFilters {
  const main = range(str(query.start_date), str(query.end_date));
  const compare = range(str(query.start_date_compare), str(query.end_date_compare));
  const period = str(query.period);
  return {
    ...defaults,
    ...(main ?? {}),
    ...(compare ? { compareStart: compare.start, compareEnd: compare.end } : {}),
    period: PERIOD_TYPES.some((p) => p.value === period) ? (period as PeriodType) : defaults.period,
    stores: storesFromQuery(query.stores),
  };
}

/** Filters → URL (legacy `onSearch`: `pickBy(identity)` plus `all_store`; compare dates only with Compare). */
export function filtersToQuery(f: FootfallFilters): Record<string, string> {
  return {
    start_date: f.start,
    end_date: f.end,
    ...(f.period === 'daily' ? {} : { period: f.period }),
    ...(isCompare(f) ? { start_date_compare: f.compareStart, end_date_compare: f.compareEnd } : {}),
    ...(f.stores.length
      ? {
          stores: JSON.stringify(
            f.stores.map(({ store_name, id_store, store_alias }) => ({ store_name, id_store, store_alias })),
          ),
        }
      : {}),
    action: 'all',
    all_store: f.stores.length ? '0' : '1',
  };
}

/** Filters → request (legacy `paramsFinal`: no `period` for Daily or Compare; store ids only). */
export function requestParams(f: FootfallFilters): FootfallParams {
  return {
    start_date: f.start,
    end_date: f.end,
    action: 'all',
    all_store: f.stores.length ? 0 : 1,
    ...(f.period === 'daily' || f.period === 'custom' ? {} : { period: f.period }),
    ...(f.stores.length ? { stores: f.stores.map((s) => s.id_store) } : {}),
    ...(isCompare(f) ? { start_date_compare: f.compareStart, end_date_compare: f.compareEnd } : {}),
  };
}
