// Filter state, defaults, URL format and request params, reproducing legacy all-sociolla/search-report.vue
// (`resetFilter`, `onSearch`). The URL keys are legacy's (`keywords`, `platform`, `top_n`, `per`, `start_date`,
// `end_date`), so links work in both apps.

export type Per = 'daily' | 'monthly' | 'yearly';

export const PERS: readonly { value: Per; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

export interface SearchFilters {
  /** Logged At, inclusive, `yyyy-MM-dd`. */
  start: string;
  end: string;
  /** Free-text keywords; each matches any logged keyword containing it (case ignored). Empty = all. */
  keywords: string[];
  /** Tracker sources (raw `log_from` values). Empty = all. */
  platforms: string[];
  /** Top N keywords, as typed (validated on Search). */
  topN: string;
  per: Per;
}

/** What GET /v2/search/report receives. */
export interface SearchParams {
  start_date: string;
  end_date: string;
  top_n: number;
  per: Per;
  keywords?: string[];
  platform?: string[];
}

export const DEFAULT_TOP_N = '10';
/** The most keywords one search asks for: the timeline query lists each of them. */
export const MAX_TOP_N = 1000;

/** Legacy `resetFilter`: the 1st of this month to today, top 10, daily. */
export function defaultFilters(today: string): SearchFilters {
  return {
    start: `${today.slice(0, 8)}01`,
    end: today,
    keywords: [],
    platforms: [],
    topN: DEFAULT_TOP_N,
    per: 'daily',
  };
}

/** Why Top cannot be searched, or null. */
export function topNProblem(topN: string): string | null {
  const text = topN.trim();
  if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > MAX_TOP_N) {
    return `Enter a whole number from 1 to ${MAX_TOP_N.toLocaleString('en-US')}.`;
  }
  return null;
}

type Query = Readonly<Record<string, unknown>>;

const first = (v: unknown): unknown => (Array.isArray(v) ? (v as unknown[])[0] : v);
const str = (v: unknown): string | undefined => {
  const f = first(v);
  return typeof f === 'string' && f !== '' ? f : undefined;
};
const strings = (v: unknown): string[] =>
  (Array.isArray(v) ? (v as unknown[]) : [v]).filter((x): x is string => typeof x === 'string' && x.trim() !== '');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: string | undefined): v is string =>
  v !== undefined && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const isPer = (v: string | undefined): v is Per => v === 'daily' || v === 'monthly' || v === 'yearly';

export function filtersFromQuery(query: Query, defaults: SearchFilters): SearchFilters {
  const start = str(query.start_date);
  const end = str(query.end_date);
  const period =
    isDate(start) && isDate(end) && start <= end ? { start, end } : { start: defaults.start, end: defaults.end };
  const topN = str(query.top_n);
  const per = str(query.per);
  return {
    ...period,
    keywords: [...new Set(strings(query.keywords).map((k) => k.trim()))],
    platforms: [...new Set(strings(query.platform))],
    topN: topN !== undefined && topNProblem(topN) === null ? topN : defaults.topN,
    per: isPer(per) ? per : defaults.per,
  };
}

/** Legacy URL (no `t` / `__search`: Search always asks the server). Arrays repeat their key, as vue-router writes them. */
export function filtersToQuery(f: SearchFilters): Record<string, string | string[]> {
  const q: Record<string, string | string[]> = {
    start_date: f.start,
    end_date: f.end,
    top_n: f.topN.trim(),
    per: f.per,
  };
  if (f.keywords.length) q.keywords = [...f.keywords];
  if (f.platforms.length) q.platform = [...f.platforms];
  return q;
}

/** The request for valid filters (call `topNProblem` first). */
export function requestParams(f: SearchFilters): SearchParams {
  const p: SearchParams = { start_date: f.start, end_date: f.end, top_n: Number(f.topN.trim()), per: f.per };
  if (f.keywords.length) p.keywords = [...f.keywords];
  if (f.platforms.length) p.platform = [...f.platforms];
  return p;
}
