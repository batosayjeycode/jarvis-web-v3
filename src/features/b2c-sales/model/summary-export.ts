// Sales Summary Excel (legacy onExportExcel, built in the browser): a block naming the report (dates, Group By,
// filters, Jarvis link), then every row (grouped when Group By is set; never paged) and a Total row from the
// grand total. No Subtotal and no No column, as legacy.

import type { Cell } from '@/platform/export';
import { formatDisplayDate } from '@/platform/format/date-presets';
import type { CellValue, SummaryColumn, SummaryRow } from './summary';

export interface SummaryExportInput {
  columns: readonly SummaryColumn[];
  rows: readonly SummaryRow[];
  grandTotal: Record<string, CellValue> | null;
  start: string;
  end: string;
  groupByLabels: readonly string[];
  filterText: string;
  link: string;
}

/** Rows of the information block plus the column header: written in bold. */
export const SUMMARY_HEADER_ROWS = 8;

const round2 = (n: number): number => Math.round(n * 100) / 100;

function cell(column: SummaryColumn, value: CellValue | undefined): Cell {
  if (value === null || value === undefined || value === '') return '';
  if (column.format === 'text') return String(value);
  if (column.format === 'date')
    return typeof value === 'string' ? formatDisplayDate(value.slice(0, 10)) : String(value);
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return String(value);
  return column.format === 'count' ? n : round2(n);
}

export function summaryExportRows(input: SummaryExportInput): Cell[][] {
  const { columns } = input;
  const out: Cell[][] = [
    ['Sales Summary'],
    ['Start Date', formatDisplayDate(input.start)],
    ['End Date', formatDisplayDate(input.end)],
    ['Group By', input.groupByLabels.length ? input.groupByLabels.join(' >> ') : '-'],
    ['Filter', input.filterText],
    ['Jarvis Link', input.link],
    [],
    columns.map((c) => c.label),
  ];
  for (const r of input.rows) out.push(columns.map((c) => cell(c, r.cells[c.key])));
  const total = input.grandTotal;
  if (total) out.push(columns.map((c, i) => (i === 0 ? 'Total' : c.label_column ? '' : cell(c, total[c.key]))));
  return out;
}
