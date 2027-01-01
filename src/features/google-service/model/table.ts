// Table helpers shared by the Google Service reports: GA rows are flat records of strings.

import type { DataColumn } from '@/ui/primitives';
import type { GaRow } from '../api/common';
import { formatCount, sumOf, toNumber } from './format';

export interface GaColumn extends DataColumn {
  /** Numbers are right-aligned, sorted by value and summed in the footer. */
  numeric: boolean;
  /** Cell text; numbers default to legacy `price` (rounded, grouped). */
  format?: (value: unknown) => string;
}

export const textColumn = (key: string, label: string): GaColumn => ({ key, label, numeric: false, sortable: true });
export const numberColumn = (key: string, label: string, format?: (v: unknown) => string): GaColumn => ({
  key,
  label,
  numeric: true,
  align: 'end',
  sortable: true,
  ...(format ? { format } : {}),
});

const textOf = (v: unknown): string =>
  v === null || v === undefined
    ? ''
    : typeof v === 'string'
      ? v
      : typeof v === 'number' || typeof v === 'boolean'
        ? String(v)
        : '';

/** A cell as shown. Empty footer cells stay empty. */
export function cellText(row: GaRow, column: GaColumn): string {
  const value = row[column.key];
  if (value === undefined || value === null || value === '') return '';
  if (column.format) return column.format(value);
  return column.numeric ? formatCount(value) : textOf(value);
}

/** Sort value: numbers by value, text as text. */
export const sortValueFor =
  (columns: readonly GaColumn[]) =>
  (row: GaRow, key: string): unknown => {
    const column = columns.find((c) => c.key === key);
    return column?.numeric ? toNumber(row[key]) : row[key];
  };

/** Keyword search (useClientDataset `searchText`): the shown columns, as stored and as shown. */
export const searchTextFor =
  (columns: readonly GaColumn[]) =>
  (row: GaRow): unknown[] => [...columns.map((c) => row[c.key]), ...columns.map((c) => cellText(row, c))];

export interface FooterSpec {
  /** The columns the footer sums (legacy `arrIncludeKey`). */
  keys: readonly string[];
  /** Re-derived values (legacy `objFormula`), computed from the summed row. */
  derive?: (sums: Readonly<Record<string, number>>) => Record<string, number>;
}

/**
 * Legacy footer rows: Subtotal over the rows of the page, Grand Total over every row. The label goes in the
 * first column (legacy `idxPosition: 0`).
 */
export function footerRows(
  columns: readonly GaColumn[],
  pageRows: readonly GaRow[],
  allRows: readonly GaRow[],
  spec: FooterSpec,
): GaRow[] {
  const first = columns[0]?.key ?? '';
  const row = (label: string, rows: readonly GaRow[]): GaRow => {
    const sums = Object.fromEntries(spec.keys.map((k) => [k, sumOf(rows, k)]));
    const values = { ...sums, ...(spec.derive?.(sums) ?? {}) };
    return { ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])), [first]: label };
  };
  return allRows.length ? [row('Subtotal', pageRows), row('Grand Total', allRows)] : [];
}
