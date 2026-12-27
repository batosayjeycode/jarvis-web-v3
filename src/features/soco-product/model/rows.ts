// One row per product combination, and how it is shown, sorted, highlighted and exported.

import type { DataColumn } from '@/ui/primitives';
import { formatDecimal } from '@/platform/format/number';
import { columnKind, columnLabel, COLUMN_KEYS, FROZEN_WIDTHS, KEYWORD_COLUMNS, type ColumnKey } from './columns';
import type { SocoFilters } from './filters';

export type CellValue = string | number | boolean | null;

export interface SocoRow {
  /** Unique per row: the combination id (`id_product_attribute`). */
  id: string;
  values: Readonly<Partial<Record<ColumnKey, CellValue>>>;
}

/** Table columns. With `frozen`, the first five are pinned at their legacy widths. */
export function columns(frozen: boolean): DataColumn[] {
  return COLUMN_KEYS.map((key) => {
    const width = FROZEN_WIDTHS[key];
    return {
      key,
      label: columnLabel(key),
      sortable: true,
      ...(columnKind(key) === 'number' ? { align: 'end' as const } : {}),
      ...(frozen && width !== undefined ? { sticky: true, width } : {}),
    };
  });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/**
 * Legacy `plainDate(value, 'DD/MMM/YYYY HH:mm:ss')` (moment.utc): the API already converts the time to the
 * country zone, so it is shown as sent, with no second time-zone shift.
 */
export function formatRegistered(value: CellValue): string {
  if (typeof value !== 'string' || !value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${MONTHS[d.getUTCMonth()] ?? ''}/${String(d.getUTCFullYear())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

export function cellText(row: SocoRow, key: string): string {
  const value = row.values[key as ColumnKey] ?? null;
  switch (columnKind(key)) {
    case 'boolean':
      return value === null ? '' : value === true || value === 'true' ? 'Yes' : 'No';
    case 'number':
      return value === null || value === '' ? '' : formatDecimal(value);
    case 'datetime':
      return formatRegistered(value);
    default:
      return value === null ? '' : String(value);
  }
}

/** Sort value (useClientDataset `valueFor`): numbers by value, flags No before Yes, dates by time. */
export function sortValue(row: SocoRow, key: string): unknown {
  const value = row.values[key as ColumnKey] ?? null;
  switch (columnKind(key)) {
    case 'boolean':
      return value === null ? null : value === true || value === 'true' ? 1 : 0;
    case 'number':
      return value === null || value === '' ? null : Number(value);
    default:
      return value;
  }
}

/**
 * Terms to highlight in a column (legacy span-highlight): the "Filter By" column shows its Keyword Filter
 * terms; the keyword-searched columns show the keywords; other columns nothing.
 */
export function highlightTerms(key: string, applied: SocoFilters | null): readonly string[] {
  if (!applied) return [];
  if (key === applied.filterBy && applied.keywordFilter.length) return applied.keywordFilter;
  return KEYWORD_COLUMNS.includes(key) ? applied.keywords : [];
}

/** CSV rows (header first) for the rows as shown: sorted, every page. */
export function exportRows(rows: readonly SocoRow[]): string[][] {
  return [COLUMN_KEYS.map(columnLabel), ...rows.map((row) => COLUMN_KEYS.map((key) => cellText(row, key)))];
}
