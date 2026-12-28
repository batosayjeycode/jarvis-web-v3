// The report scope every Google Service tab shares (legacy component/ga-data-filter.vue plus each tab's
// `resetFilter`/`onSearch`): a Period (default: the 1st of this month to today, legacy `startDateMonth`) and
// one GA4 Property. The URL keeps legacy's keys, so links work in both apps: `start_date`, `end_date` and
// `property_id` as the JSON of `{id, name}`.

import type { LocationQuery } from 'vue-router';

export interface GaProperty {
  id: string;
  name: string;
}

export interface GaScope {
  /** Inclusive dates, `yyyy-MM-dd`. */
  start: string;
  end: string;
  /** null until the property list has loaded and the first one is picked. */
  property: GaProperty | null;
}

/** What every GA report endpoint receives. */
export interface GaScopeParams {
  start_date: string;
  end_date: string;
  property_id: string;
}

type Query = LocationQuery | Readonly<Record<string, string>>;

export const str = (v: unknown): string =>
  typeof v === 'string' ? v : Array.isArray(v) && typeof v[0] === 'string' ? v[0] : '';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Legacy `startDateMonth`: the 1st of the current month to today. */
export const defaultScope = (today: string): GaScope => ({
  start: `${today.slice(0, 8)}01`,
  end: today,
  property: null,
});

/** `{id, name}` from its URL JSON; anything else is no property. */
export function propertyFromQuery(value: unknown): GaProperty | null {
  try {
    const parsed: unknown = JSON.parse(str(value));
    if (parsed && typeof parsed === 'object') {
      const { id, name } = parsed as { id?: unknown; name?: unknown };
      if ((typeof id === 'string' || typeof id === 'number') && String(id)) {
        return { id: String(id), name: typeof name === 'string' && name ? name : String(id) };
      }
    }
  } catch {
    // not JSON: no property
  }
  return null;
}

export function scopeFromQuery(query: Query, defaults: GaScope): GaScope {
  const start = str(query.start_date);
  const end = str(query.end_date);
  const valid = DATE.test(start) && DATE.test(end) && start <= end;
  return {
    start: valid ? start : defaults.start,
    end: valid ? end : defaults.end,
    property: propertyFromQuery(query.property_id) ?? defaults.property,
  };
}

export function scopeToQuery(s: GaScope): Record<string, string> {
  return {
    start_date: s.start,
    end_date: s.end,
    ...(s.property ? { property_id: JSON.stringify({ id: s.property.id, name: s.property.name }) } : {}),
  };
}

/** The request scope; null without a property (every report needs one). */
export function scopeParams(s: GaScope): GaScopeParams | null {
  return s.property ? { start_date: s.start, end_date: s.end, property_id: s.property.id } : null;
}
