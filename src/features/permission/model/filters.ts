// Column filters of the Permission tabs. Legacy put a search box above each column and kept the values in the
// URL under the column key (date ranges as `<key>_date_from` / `<key>_date_to`); v3 keeps those keys, so a
// legacy link opens with the same filters. Search turns them into the Mongo `filter` the API takes:
//   text      any part, case ignored: { $regex: <escaped, lower case>, $options: 'i' }   (legacy `regex`)
//   number    the exact number
//   status    true / false (legacy Active / Inactive)
//   choice    one of fixed values, exactly
//   date      a day range in the country's time zone: { $gte: start of From, $lte: end of To }
//   datetime  a minute range in the country's time zone: { $gte: From, $lte: the end of To's minute }

import { TZDate } from '@date-fns/tz';
import type { LocationQuery } from 'vue-router';

export type FilterKind = 'text' | 'number' | 'status' | 'choice' | 'date' | 'datetime';

export interface FilterChoice {
  value: string;
  label: string;
}

export interface FilterField {
  key: string;
  label: string;
  kind: FilterKind;
  /** `choice` fields: the values offered. */
  options?: readonly FilterChoice[];
  /** Date ranges: both ends must be set. */
  required?: boolean;
  /** Turns a URL value into a form value (legacy links); '' when it means no filter. */
  fromUrl?: (value: string) => string;
  /** Placeholder for text and number boxes. */
  placeholder?: string;
}

/** Form values by URL key; '' = no filter. */
export type FilterValues = Readonly<Record<string, string>>;

export const dateFromKey = (key: string): string => `${key}_date_from`;
export const dateToKey = (key: string): string => `${key}_date_to`;
const isRange = (field: FilterField): boolean => field.kind === 'date' || field.kind === 'datetime';

/** The URL keys a field uses. */
export const urlKeysOf = (field: FilterField): string[] =>
  isRange(field) ? [dateFromKey(field.key), dateToKey(field.key)] : [field.key];

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/;

/** `yyyy-MM-ddTHH:mm` (the datetime-local format) from either format legacy wrote, or a plain day. */
function cleanDateTime(value: string, end: boolean): string {
  const m = DATE_TIME.exec(value);
  if (m) return `${m[1] ?? ''}T${m[2] ?? ''}`;
  if (ISO_DAY.test(value)) return `${value}T${end ? '23:59' : '00:00'}`;
  return '';
}

function clean(field: FilterField, urlKey: string, raw: unknown): string {
  const first = typeof raw === 'string' ? raw : Array.isArray(raw) && typeof raw[0] === 'string' ? raw[0] : '';
  const value = field.fromUrl ? field.fromUrl(first.trim()) : first.trim();
  switch (field.kind) {
    case 'status':
      return value === 'true' || value === 'false' ? value : '';
    case 'choice':
      return field.options?.some((o) => o.value === value) ? value : '';
    case 'date':
      return ISO_DAY.test(value) ? value : '';
    case 'datetime':
      return cleanDateTime(value, urlKey === dateToKey(field.key));
    default:
      return value;
  }
}

export const emptyValues = (fields: readonly FilterField[]): FilterValues =>
  Object.fromEntries(fields.flatMap(urlKeysOf).map((k) => [k, '']));

/** The form from the URL; `defaults` fill the keys the URL does not set. */
export function valuesFromQuery(
  fields: readonly FilterField[],
  query: LocationQuery,
  defaults: FilterValues = {},
): FilterValues {
  return Object.fromEntries(
    fields.flatMap((field) =>
      urlKeysOf(field).map((k) => {
        const value = query[k] === undefined ? '' : clean(field, k, query[k]);
        return [k, value || (query[k] === undefined ? (defaults[k] ?? '') : '')] as const;
      }),
    ),
  );
}

/** Only the set filters (an empty search keeps the URL short). */
export function valuesToQuery(values: FilterValues): Record<string, string> {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() !== ''));
}

export function sameValues(a: FilterValues, b: FilterValues): boolean {
  const qa = valuesToQuery(a);
  const qb = valuesToQuery(b);
  const keys = Object.keys(qa);
  return keys.length === Object.keys(qb).length && keys.every((k) => qa[k] === qb[k]);
}

export const activeCount = (values: FilterValues): number => Object.keys(valuesToQuery(values)).length;

/** The reason Search cannot run, or null. */
export function invalidReason(fields: readonly FilterField[], values: FilterValues): string | null {
  for (const field of fields) {
    if (field.kind === 'number') {
      const v = (values[field.key] ?? '').trim();
      if (v !== '' && !/^\d+$/.test(v)) return `${field.label} must be a whole number.`;
    }
    if (isRange(field)) {
      const from = values[dateFromKey(field.key)] ?? '';
      const to = values[dateToKey(field.key)] ?? '';
      if (field.required && (!from || !to)) return `${field.label} From and To are required.`;
      if (from && to && from > to) return `${field.label}: From must be on or before To.`;
    }
  }
  return null;
}

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function bound(value: string, end: boolean, kind: 'date' | 'datetime', timeZone: string): string {
  const [day = '', time = ''] = value.split('T');
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  let at: TZDate;
  if (kind === 'date') {
    at = end ? new TZDate(y, m - 1, d, 23, 59, 59, 999, timeZone) : new TZDate(y, m - 1, d, 0, 0, 0, 0, timeZone);
  } else {
    const [h, min] = time.split(':').map(Number) as [number, number];
    at = end ? new TZDate(y, m - 1, d, h, min, 59, 999, timeZone) : new TZDate(y, m - 1, d, h, min, 0, 0, timeZone);
  }
  return new Date(at.getTime()).toISOString();
}

/** The API filter for the set values. */
export function filterOf(
  fields: readonly FilterField[],
  values: FilterValues,
  timeZone: string,
): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.kind === 'date' || field.kind === 'datetime') {
      const from = values[dateFromKey(field.key)] ?? '';
      const to = values[dateToKey(field.key)] ?? '';
      if (!from && !to) continue;
      filter[field.key] = {
        ...(from ? { $gte: bound(from, false, field.kind, timeZone) } : {}),
        ...(to ? { $lte: bound(to, true, field.kind, timeZone) } : {}),
      };
      continue;
    }
    const value = (values[field.key] ?? '').trim();
    if (!value) continue;
    if (field.kind === 'text') filter[field.key] = { $regex: escapeRegExp(value.toLowerCase()), $options: 'i' };
    else if (field.kind === 'number') filter[field.key] = Number(value);
    else if (field.kind === 'status') filter[field.key] = value === 'true';
    else filter[field.key] = value;
  }
  return filter;
}
