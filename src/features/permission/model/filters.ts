// Column filters of the User and User Role tabs. Legacy put a search box above each column and kept the values
// in the URL under the column key (dates as `<key>_date_from` / `<key>_date_to`); v3 keeps those keys, so a
// legacy link opens with the same filters. Search turns them into the Mongo `filter` the API takes:
//   text    any part, case ignored: { $regex: <escaped, lower case>, $options: 'i' }   (legacy `regex`)
//   number  the exact number
//   status  true / false (legacy Active / Inactive)
//   date    a day range in the country's time zone: { $gte: start of From, $lte: end of To }

import { TZDate } from '@date-fns/tz';
import type { LocationQuery } from 'vue-router';

export type FilterKind = 'text' | 'number' | 'status' | 'date';

export interface FilterField {
  key: string;
  label: string;
  kind: FilterKind;
}

/** Form values by URL key; '' = no filter. */
export type FilterValues = Readonly<Record<string, string>>;

export const dateFromKey = (key: string): string => `${key}_date_from`;
export const dateToKey = (key: string): string => `${key}_date_to`;

/** The URL keys a field uses. */
export const urlKeysOf = (field: FilterField): string[] =>
  field.kind === 'date' ? [dateFromKey(field.key), dateToKey(field.key)] : [field.key];

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function clean(field: FilterField, raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : Array.isArray(raw) && typeof raw[0] === 'string' ? raw[0] : '';
  if (field.kind === 'status') return value === 'true' || value === 'false' ? value : '';
  if (field.kind === 'date') return ISO_DAY.test(value) ? value : '';
  return value;
}

export const emptyValues = (fields: readonly FilterField[]): FilterValues =>
  Object.fromEntries(fields.flatMap(urlKeysOf).map((k) => [k, '']));

export function valuesFromQuery(fields: readonly FilterField[], query: LocationQuery): FilterValues {
  return Object.fromEntries(
    fields.flatMap((field) => urlKeysOf(field).map((k) => [k, clean(field, query[k])] as const)),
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
    if (field.kind === 'date') {
      const from = values[dateFromKey(field.key)] ?? '';
      const to = values[dateToKey(field.key)] ?? '';
      if (from && to && from > to) return `${field.label}: From must be on or before To.`;
    }
  }
  return null;
}

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function dayBound(day: string, end: boolean, timeZone: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const at = end ? new TZDate(y, m - 1, d, 23, 59, 59, 999, timeZone) : new TZDate(y, m - 1, d, 0, 0, 0, 0, timeZone);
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
    if (field.kind === 'date') {
      const from = values[dateFromKey(field.key)] ?? '';
      const to = values[dateToKey(field.key)] ?? '';
      if (!from && !to) continue;
      filter[field.key] = {
        ...(from ? { $gte: dayBound(from, false, timeZone) } : {}),
        ...(to ? { $lte: dayBound(to, true, timeZone) } : {}),
      };
      continue;
    }
    const value = (values[field.key] ?? '').trim();
    if (!value) continue;
    if (field.kind === 'text') filter[field.key] = { $regex: escapeRegExp(value.toLowerCase()), $options: 'i' };
    else if (field.kind === 'number') filter[field.key] = Number(value);
    else filter[field.key] = value === 'true';
  }
  return filter;
}
