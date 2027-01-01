// Keyword search over rows already in memory (no request, ever). Every word of the keyword must appear somewhere
// in a row, in any column and in any order, ignoring case and accents. A row is searched as text: the values a
// page gives for it (`SearchText`), or by default every value it holds except its `id`. Numbers match as written
// raw (1234567.5) and as Jarvis shows them (1.234.567,5 or 1.234.567,50), also when sent as text; ISO dates as stored (2026-12-01) and as shown
// (01/Dec/2026); yes/no flags as Yes or No.

import { formatDisplayDate } from '@/platform/format/date-presets';

/** What a row is searched by: its text, or values turned into text (nested arrays and objects included). */
export type SearchText<T> = (row: T) => string | readonly unknown[];

const shown = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const shown2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ISO_DATE = /^(\d{4}-\d{2}-\d{2})/;
const NUMERIC = /^-?\d+(\.\d+)?$/;

/** A number as stored and as Jarvis shows it (1.234.567 / 7,5 / 7,50). */
function numberTexts(n: number, out: string[]): void {
  if (!Number.isFinite(n)) return;
  out.push(String(n), shown.format(n));
  if (!Number.isInteger(n)) out.push(shown2.format(n));
}

/** Lower case, without accents, so "Café" matches "cafe". */
export const normalizeSearch = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** The words a row must all contain; none for a blank keyword. */
export const searchTerms = (keyword: string): string[] => normalizeSearch(keyword).split(/\s+/).filter(Boolean);

function collect(value: unknown, out: string[], depth: number): void {
  if (value === null || value === undefined || value === '') return;
  if (typeof value === 'string') {
    out.push(value);
    const date = ISO_DATE.exec(value);
    if (date?.[1]) out.push(formatDisplayDate(date[1]));
    else if (NUMERIC.test(value)) numberTexts(Number(value), out); // numbers the server sends as text
  } else if (typeof value === 'number') {
    numberTexts(value, out);
  } else if (typeof value === 'boolean') {
    out.push(value ? 'Yes' : 'No');
  } else if (typeof value === 'bigint') {
    out.push(value.toString());
  } else if (value instanceof Date) {
    if (!Number.isNaN(value.getTime()))
      out.push(value.toISOString().slice(0, 10), formatDisplayDate(value.toISOString().slice(0, 10)));
  } else if (depth < 4 && Array.isArray(value)) {
    for (const v of value as unknown[]) collect(v, out, depth + 1);
  } else if (depth < 4 && typeof value === 'object') {
    for (const v of Object.values(value)) collect(v, out, depth + 1);
  }
}

/** A row's searchable text, normalised (values joined by a separator no keyword contains). */
export function rowSearchText(value: string | readonly unknown[]): string {
  const parts: string[] = [];
  collect(value, parts, 0);
  return normalizeSearch(parts.join('\u0001'));
}

/** Default: every value of the row except `id` (an internal key nobody sees). */
export function defaultSearchText(row: unknown): readonly unknown[] {
  if (typeof row !== 'object' || row === null) return [row];
  return Object.entries(row)
    .filter(([key]) => key !== 'id')
    .map(([, v]) => v as unknown);
}

/**
 * Makes a row filter. Each row's text is worked out once, on its first search, and kept with the row object (a
 * re-sort or the next keystroke reuses it; rows of a new search are new objects and get their own).
 */
export function createRowSearch<T>(
  searchText: SearchText<T> = defaultSearchText,
): (rows: readonly T[], keyword: string) => readonly T[] {
  const cache = new WeakMap<object, string>();
  const textOf = (row: T): string => {
    if (typeof row !== 'object' || row === null) return rowSearchText(searchText(row));
    let text = cache.get(row);
    if (text === undefined) {
      text = rowSearchText(searchText(row));
      cache.set(row, text);
    }
    return text;
  };
  return (rows, keyword) => {
    const terms = searchTerms(keyword);
    if (!terms.length) return rows;
    return rows.filter((row) => {
      const text = textOf(row);
      return terms.every((t) => text.includes(t));
    });
  };
}
