// One row per wishlisted product combination (legacy `tableStructure`): columns, header text (lodash
// startCase), how values are shown, sorted and exported.

import { startCase } from 'lodash-es';
import type { DataColumn } from '@/ui/primitives';

export const COLUMN_KEYS = ['reference', 'product_name', 'product_attribute', 'brand', 'total_wishlist'] as const;
export type ColumnKey = (typeof COLUMN_KEYS)[number];

export type CellValue = string | number | null;

export interface WishlistRow {
  /**
   * The API groups by reference, name, variant and brand, so together they identify a row. Used to catch a
   * record sent twice across chunks.
   */
  id: string;
  values: Readonly<Record<ColumnKey, CellValue>>;
}

export const columnLabel = (key: ColumnKey): string => startCase(key);

export const columns = (): DataColumn[] =>
  COLUMN_KEYS.map((key) => ({
    key,
    label: columnLabel(key),
    sortable: true,
    ...(key === 'total_wishlist' ? { align: 'end' as const } : {}),
  }));

/** Values are shown as sent (legacy `type: 'text'`), the count included. */
export function cellText(row: WishlistRow, key: string): string {
  const value = row.values[key as ColumnKey] ?? null;
  return value === null ? '' : String(value);
}

/** Sort value (local sort once every record is loaded): the count by value, the rest as text. */
export function sortValue(row: WishlistRow, key: string): unknown {
  const value = row.values[key as ColumnKey] ?? null;
  if (key === 'total_wishlist') return value === null || value === '' ? null : Number(value);
  return value;
}

/**
 * Terms to mark in every cell (legacy span-highlight on each text column): the searched keyword as one phrase,
 * case-insensitive, every occurrence.
 */
export function highlightTerms(applied: { keyword: string } | null): readonly string[] {
  const keyword = applied?.keyword.trim() ?? '';
  return keyword ? [keyword] : [];
}

/** CSV rows (header first) for the rows as shown: sorted, every page. */
export function exportRows(rows: readonly WishlistRow[]): string[][] {
  return [COLUMN_KEYS.map(columnLabel), ...rows.map((row) => COLUMN_KEYS.map((key) => cellText(row, key)))];
}
