// Contribution table: columns, colour bands, Grand Total, sort and CSV rows. Reproduces legacy
// contribution-dashboard.vue (`doProcess`, `tableDataFormat`, `getListPercentage`, `sortTableData`,
// `buildExportTable`); golden-tested against those functions.

import { startCase } from 'lodash-es';

export interface ContributionResponse {
  data: Record<string, string | number | null>[];
  grandtotal: Record<string, string | number | null>[];
}

/** Bands relative to the column's Grand Total: up-1 ≥ +10 %, up-2 ≥ +30 %, up-3 ≥ +50 %, up-4 ≥ +100 %. */
export type HeatTone = 'up-1' | 'up-2' | 'up-3' | 'up-4' | 'down-1' | 'down-2' | 'down-3' | 'down-4';

export interface ContributionColumn {
  key: string;
  label: string;
}
export interface ContributionCell {
  value: string;
  tone: HeatTone | null;
}
export interface ContributionRow {
  id: string;
  grandTotal: boolean;
  cells: Record<string, ContributionCell>;
}
export interface ContributionTable {
  columns: ContributionColumn[];
  rows: ContributionRow[];
}
export interface TableSort {
  key: string;
  direction: 'asc' | 'desc';
}

export const FIXED_COLUMNS = ['store_name', 'store_alias', 'store_size'] as const;
const FIXED_LABELS: Record<string, string> = {
  store_name: 'Store Name',
  store_alias: 'Store Alias',
  store_size: 'Size',
};
const isFixed = (key: string): boolean => (FIXED_COLUMNS as readonly string[]).includes(key);

/** Legacy header text: `headParam` for the fixed columns, else lodash `startCase`. */
export const columnLabel = (key: string): string => FIXED_LABELS[key] ?? startCase(key);

const toText = (v: string | number | null | undefined): string => (v === null || v === undefined ? '' : String(v));
/** Legacy `parseFloat(value.toString().replace('%', ''))` (first `%` only). */
const toNumber = (v: string | number | null | undefined): number => parseFloat(toText(v).replace('%', ''));

interface Thresholds {
  more10: number;
  more30: number;
  more50: number;
  more100: number;
  less10: number;
  less30: number;
  less50: number;
  less100: number;
}

function thresholds(total: number): Thresholds {
  return {
    more10: total + (total * 10) / 100,
    more30: total + (total * 30) / 100,
    more50: total + (total * 50) / 100,
    more100: total + total,
    less10: total - (total * 10) / 100,
    less30: total - (total * 30) / 100,
    less50: total - (total * 50) / 100,
    less100: total - total,
  };
}

/** Legacy band rules, in legacy order (the first match wins). */
export function toneFor(value: number, t: Thresholds): HeatTone | null {
  if (value === 0 && t.more100 === 0) return null;
  if (value >= t.more10 && value < t.more30) return 'up-1';
  if (value >= t.more30 && value < t.more50) return 'up-2';
  if (value >= t.more50 && value < t.more100) return 'up-3';
  if (value >= t.more100) return 'up-4';
  if (value <= t.less10 && value > t.less30) return 'down-1';
  if (value <= t.less30 && value > t.less50) return 'down-2';
  if (value <= t.less50 && value > t.less100) return 'down-3';
  if (value <= t.less100) return 'down-4';
  return null;
}

function mergeTotals(grandtotal: ContributionResponse['grandtotal']): Record<string, string | number | null> {
  const merged: Record<string, string | number | null> = {};
  for (const entry of grandtotal) Object.assign(merged, entry);
  return merged;
}

function shape(response: ContributionResponse): ContributionTable {
  const totals = mergeTotals(response.grandtotal);
  const keys = Object.keys(totals).filter((k) => !isFixed(k));
  const columns = [...FIXED_COLUMNS, ...keys].map((key) => ({ key, label: columnLabel(key) }));
  const limits = new Map(keys.map((k) => [k, thresholds(toNumber(totals[k]))]));
  const rows = response.data.map((row, i): ContributionRow => {
    const cells: Record<string, ContributionCell> = {};
    for (const { key } of columns) {
      const raw = row[key];
      const limit = isFixed(key) ? undefined : limits.get(key);
      const tone = limit && raw !== undefined && raw !== null ? toneFor(toNumber(raw), limit) : null;
      cells[key] = { value: toText(raw), tone };
    }
    return { id: `${toText(row.store_alias)}#${i}`, grandTotal: false, cells };
  });
  const totalCells: Record<string, ContributionCell> = {
    store_name: { value: 'Grand Total', tone: null },
    store_alias: { value: '', tone: null },
    store_size: { value: '', tone: null },
  };
  for (const k of keys) totalCells[k] = { value: toText(totals[k]), tone: null };
  rows.push({ id: 'grand-total', grandTotal: true, cells: totalCells });
  return { columns, rows };
}

/** What the screen shows: empty (no columns) without rows or totals, like legacy `doProcess`. */
export function buildTable(response: ContributionResponse): ContributionTable {
  if (!response.data.length || !response.grandtotal.length) return { columns: [], rows: [] };
  return shape(response);
}

/** Legacy `toComparableCell`: number (with `%` ignored), else lower-case text; empty → null. */
function comparable(cell: ContributionCell | undefined): number | string | null {
  const raw = cell?.value ?? '';
  if (raw === '') return null;
  const num = toNumber(raw);
  return Number.isNaN(num) ? raw.toLowerCase() : num;
}

/** JS relational `>` between number|string, as legacy's untyped comparison does it. */
const greater = (a: number | string, b: number | string): boolean =>
  typeof a === typeof b ? a > b : Number(a) > Number(b);

/** Legacy `sortTableData`: the Grand Total row stays last; empty values sort last. */
export function sortRows(rows: readonly ContributionRow[], sort: TableSort | null): ContributionRow[] {
  if (!sort) return [...rows];
  const dir = sort.direction === 'desc' ? -1 : 1;
  const total = rows.find((r) => r.grandTotal);
  const body = rows.filter((r) => !r.grandTotal);
  body.sort((a, b) => {
    const av = comparable(a.cells[sort.key]);
    const bv = comparable(b.cells[sort.key]);
    if (av === bv) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    return greater(av, bv) ? dir : -dir;
  });
  return total ? [...body, total] : body;
}

/**
 * CSV rows (legacy `buildExportTable` + `getSturcturedCsv`): always the fixed headers and a Grand Total
 * row, even for an empty result.
 */
export function exportRows(response: ContributionResponse | null, sort: TableSort | null): string[][] {
  const table = shape(response ?? { data: [], grandtotal: [] });
  const rows = sortRows(table.rows, sort);
  return [
    table.columns.map((c) => c.label),
    ...rows.map((row) => table.columns.map((c) => row.cells[c.key]?.value ?? '')),
  ];
}
