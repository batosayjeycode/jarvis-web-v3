// Saved queries (legacy data-generator.vue, Saved Query sub-tab): the list's Mongo filter, its columns and
// rows, and what Apply Search restores. Dates are instants: a saved period is stored as the start of each
// day; they are shown and filtered in the country's zone (legacy used the device zone, the same for users in
// the country).

import { TZDate } from '@date-fns/tz';
import { formatDisplayDate, todayIn } from '@/platform/format/date-presets';
import type { GaField } from '../api/data-generator';
import type { NewSavedQuery, SavedQuery, SavedQueryFilter } from '../api/saved-query';
import type { GaRow } from '../api/common';
import { knownKeys, type GeneratorFilters } from './data-generator';
import { defaultScope, type GaProperty, type GaScope } from './filters';
import { numberColumn, textColumn, type GaColumn } from './table';

export interface SavedFilters extends GaScope {
  keywords: string;
}

export const savedDefaults = (today: string): SavedFilters => ({ ...defaultScope(today), keywords: '' });

const parts = (date: string): [number, number, number] => {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number);
  return [y, m - 1, d];
};

/** `yyyy-MM-dd` at 00:00:00.000 in `timeZone`, as a UTC ISO instant (legacy moment `toISOString`). */
export const startOfDayIso = (date: string, timeZone: string): string =>
  new Date(new TZDate(...parts(date), 0, 0, 0, 0, timeZone).getTime()).toISOString();

/** `yyyy-MM-dd` at 23:59:59.999 in `timeZone`, as a UTC ISO instant. */
export const endOfDayIso = (date: string, timeZone: string): string =>
  new Date(new TZDate(...parts(date), 23, 59, 59, 999, timeZone).getTime()).toISOString();

/** An instant's date in `timeZone` (`yyyy-MM-dd`), or '' for no valid instant. */
export function dateIn(iso: string, timeZone: string): string {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? '' : todayIn(timeZone, new Date(time));
}

const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Legacy list filter: queries whose period lies inside the Period, saved for the Property, and whose keyword
 * contains the Keyword (case-insensitive, matched as typed).
 */
export function savedQueryFilter(f: SavedFilters, timeZone: string): SavedQueryFilter | null {
  if (!f.property) return null;
  const keyword = f.keywords.trim();
  return {
    start_date: { $gte: startOfDayIso(f.start, timeZone) },
    end_date: { $lte: endOfDayIso(f.end, timeZone) },
    property_id: f.property.id,
    ...(keyword ? { keywords: { $regex: escapeRegex(keyword), $options: 'i' as const } } : {}),
  };
}

/** What Save Query sends for the generated report (legacy `doSaveQuery`). */
export function newSavedQuery(name: string, f: GeneratorFilters, timeZone: string): NewSavedQuery | null {
  if (!f.property) return null;
  return {
    name: name.trim(),
    start_date: startOfDayIso(f.start, timeZone),
    end_date: startOfDayIso(f.end, timeZone),
    property_id: f.property.id,
    dimensions: [...f.dimensions],
    metrics: [...f.metrics],
    ...(f.keywords.trim() ? { keywords: f.keywords.trim() } : {}),
    source: 'analytics',
  };
}

/**
 * Legacy columns (DE-12313): names next to ids, End Date after Start Date. Twelve columns scroll sideways (as
 * legacy); Id and Name stay in view meanwhile so each row is still recognisable beside Apply Search / Delete.
 */
export const SAVED_COLUMNS: readonly GaColumn[] = [
  { ...numberColumn('id', 'Id', (v) => (typeof v === 'string' ? v : '')), sticky: true, width: 72 },
  { ...textColumn('name', 'Name'), sticky: true, width: 200 },
  textColumn('account_id', 'Account Id'),
  textColumn('account_name', 'Account Name'),
  textColumn('property_id', 'Property Id'),
  textColumn('property_name', 'Property Name'),
  textColumn('dimensions', 'Dimensions'),
  textColumn('keywords', 'Keywords'),
  textColumn('metrics', 'Metrics'),
  { ...textColumn('start_date', 'Start Date'), format: (v) => formatDisplayDate(typeof v === 'string' ? v : '') },
  { ...textColumn('end_date', 'End Date'), format: (v) => formatDisplayDate(typeof v === 'string' ? v : '') },
  { key: 'action', label: 'Action', numeric: false, sortable: false },
];

/**
 * A saved query as a table row: lists joined, dates in the country's zone (`yyyy-MM-dd`, so they sort), the
 * property's name from the list (its id when unknown), the legacy account id as its own name (Account is
 * gone since DE-12376), `-` for empty values. `_id` keeps the row's identity for Apply Search and Delete.
 */
export function savedRow(q: SavedQuery, properties: readonly GaProperty[], timeZone: string): GaRow {
  const dash = (v: string): string => v || '-';
  const property = properties.find((p) => p.id === q.property_id);
  return {
    _id: q._id,
    id: q.id === null ? '' : String(q.id),
    name: dash(q.name),
    account_id: dash(q.account_id),
    account_name: dash(q.account_id),
    property_id: dash(q.property_id),
    property_name: q.property_id ? (property?.name ?? q.property_id) : '-',
    dimensions: q.dimensions.length ? q.dimensions.join(', ') : '-',
    keywords: dash(q.keywords),
    metrics: q.metrics.length ? q.metrics.join(', ') : '-',
    start_date: dateIn(q.start_date, timeZone),
    end_date: dateIn(q.end_date, timeZone),
  };
}

export interface AppliedSaved {
  filters: GeneratorFilters;
  /** Saved fields GA4 no longer has, left out. */
  skipped: number;
}

/**
 * The Data Preview filters a saved query opens (legacy `onApplySearch`): its period, property and keyword,
 * and the saved fields the property still has. null for a Universal Analytics query (no property).
 */
export function appliedSaved(
  q: SavedQuery,
  properties: readonly GaProperty[],
  metadata: { dimensions: readonly GaField[]; metrics: readonly GaField[] },
  timeZone: string,
): AppliedSaved | null {
  if (!q.property_id) return null;
  const property = properties.find((p) => p.id === q.property_id) ?? { id: q.property_id, name: q.property_id };
  const dimensions = knownKeys(q.dimensions, metadata.dimensions);
  const metrics = knownKeys(q.metrics, metadata.metrics);
  const start = dateIn(q.start_date, timeZone);
  const end = dateIn(q.end_date, timeZone);
  const fallback = savedDefaults(todayIn(timeZone));
  return {
    filters: {
      start: start || fallback.start,
      end: end || fallback.end,
      property: { ...property },
      keywords: q.keywords,
      dimensions,
      metrics,
    },
    skipped: q.dimensions.length + q.metrics.length - dimensions.length - metrics.length,
  };
}
