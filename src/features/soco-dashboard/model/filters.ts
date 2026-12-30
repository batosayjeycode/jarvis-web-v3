// Filter state, defaults, URL format and request params, reproducing legacy soco/dashboard.vue (`resetFilter`,
// `onSearch`, `finalParams`). The URL keys are legacy's, so links work in both apps.

import type { PlaceOption } from '@/features/resources';

export type Area = 'city' | 'province';

export const AREAS: readonly { value: Area; label: string }[] = [
  { value: 'city', label: 'City' },
  { value: 'province', label: 'Province' },
];

export interface SocoFilters {
  /** Inclusive dates, `yyyy-MM-dd`. */
  start: string;
  end: string;
  /** Acquisition Source: raw values; empty = all. */
  funnels: string[];
  area: Area;
  /** Used when `area` is city; empty = all. */
  cities: PlaceOption[];
  /** Used when `area` is province; empty = all. */
  provinces: PlaceOption[];
}

/** What every /v2/soco/*-report endpoint receives. */
export interface SocoParams {
  start_date: string;
  end_date: string;
  area: Area;
  city?: string[];
  province?: string[];
  registration_funnel?: string[];
}

/** Legacy `startDateMonth`: the 1st of this month to today. */
export function defaultFilters(today: string): SocoFilters {
  return { start: `${today.slice(0, 8)}01`, end: today, funnels: [], area: 'city', cities: [], provinces: [] };
}

type Query = Readonly<Record<string, unknown>>;

const first = (v: unknown): unknown => (Array.isArray(v) ? (v as unknown[])[0] : v);
const str = (v: unknown): string | undefined => {
  const f = first(v);
  return typeof f === 'string' && f !== '' ? f : undefined;
};
const strings = (v: unknown): string[] =>
  (Array.isArray(v) ? (v as unknown[]) : [v]).filter((x): x is string => typeof x === 'string' && x !== '');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: string | undefined): v is string =>
  v !== undefined && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** Legacy writes the picked options as JSON: `[{ id, city, … }]` / `[{ id, province }]`. */
function placesFromQuery(v: unknown, labelKey: Area): PlaceOption[] {
  const text = str(v);
  if (!text) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item: unknown) => {
      if (!item || typeof item !== 'object') return [];
      const o = item as Record<string, unknown>;
      const id = typeof o.id === 'number' || typeof o.id === 'string' ? String(o.id) : '';
      const name = o[labelKey] ?? o.name;
      return id ? [{ id, name: typeof name === 'string' ? name : id }] : [];
    });
  } catch {
    return [];
  }
}

export function filtersFromQuery(query: Query, defaults: SocoFilters): SocoFilters {
  const start = str(query.start_date);
  const end = str(query.end_date);
  const period =
    isDate(start) && isDate(end) && start <= end ? { start, end } : { start: defaults.start, end: defaults.end };
  const area: Area = str(query.area) === 'province' ? 'province' : 'city';
  return {
    ...period,
    funnels: strings(query.registration_funnel),
    area,
    cities: area === 'city' ? placesFromQuery(query.city, 'city') : [],
    provinces: area === 'province' ? placesFromQuery(query.province, 'province') : [],
  };
}

const placesToQuery = (places: readonly PlaceOption[], labelKey: Area): string =>
  JSON.stringify(places.map((p) => ({ id: p.id, [labelKey]: p.name })));

/** Legacy URL (no `t` cache-buster: Search always asks the server). Arrays repeat their key, as vue-router writes them. */
export function filtersToQuery(f: SocoFilters): Record<string, string | string[]> {
  const q: Record<string, string | string[]> = { start_date: f.start, end_date: f.end, area: f.area };
  if (f.funnels.length) q.registration_funnel = [...f.funnels];
  if (f.area === 'city' && f.cities.length) q.city = placesToQuery(f.cities, 'city');
  if (f.area === 'province' && f.provinces.length) q.province = placesToQuery(f.provinces, 'province');
  return q;
}

/** Legacy `finalParams`: the picked places as ids; only the chosen area's list is sent. */
export function requestParams(f: SocoFilters): SocoParams {
  const p: SocoParams = { start_date: f.start, end_date: f.end, area: f.area };
  if (f.funnels.length) p.registration_funnel = [...f.funnels];
  if (f.area === 'city' && f.cities.length) p.city = f.cities.map((c) => c.id);
  if (f.area === 'province' && f.provinces.length) p.province = f.provinces.map((c) => c.id);
  return p;
}

/** Legacy `startCase` for the acquisition source labels (`google_ads` → `Google Ads`). */
export function startCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
