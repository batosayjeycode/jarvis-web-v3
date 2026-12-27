// Footfall rows, table and chart, reproducing legacy sinclair/footfall.vue (`storeAliases`, `tableFootfall`,
// `hasStoreActivity`, the row `mapper`, `setTotalTable`, `footfallChartDataMapper`). Pure functions.

import type { DataColumn, DataHeaderGroup } from '@/ui/primitives';
import type { ChartSeries, ChartSpec } from '@/ui/chart';
import { formatDisplayDate } from '@/platform/format/date-presets';
import { formatPrice } from '@/platform/format/number';
import { isCompare, type FootfallFilters, type PeriodType } from './filters';

/** One row as sent: `created_at` (the period) plus `total_enter`/`total_exit` or `enter_<alias>`/`exit_<alias>`. */
export type RawRow = Readonly<Record<string, string | number | null>>;

export interface FootfallResponse {
  data: readonly RawRow[];
  data_compare: readonly RawRow[];
  /** Sums over the whole range (`data_footer.grand_total`). */
  grand_total: Readonly<Record<string, number>>;
  grand_total_compare: Readonly<Record<string, number>>;
}

export interface StoreColumn {
  /** Lower-case column suffix: `enter_<alias>` / `exit_<alias>`. */
  alias: string;
  label: string;
}

export interface FootfallRow {
  id: string;
  /** The period as sent (sorts chronologically). */
  period: string;
  /** The period as shown. */
  date: string;
  /** `enter_<alias>` / `exit_<alias>` → count. */
  values: Readonly<Record<string, number>>;
}

export const ALL_STORE: StoreColumn = { alias: 'all_store', label: 'All Store' };
/** UiChart shows at most 8 series: Enter and Exit for up to 4 stores; more stores are combined. */
export const MAX_CHART_STORES = 4;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * The store columns. All Store is one column. Selected stores keep their order, minus those with no
 * footfall in either range (legacy `hasStoreActivity`), so Compare shows the same columns in both tables.
 */
export function storeColumns(applied: FootfallFilters, response: FootfallResponse): StoreColumn[] {
  if (!applied.stores.length) return [ALL_STORE];
  const active = (alias: string): boolean =>
    [response.grand_total, response.grand_total_compare].some(
      (t) => num(t[`enter_${alias}`]) > 0 || num(t[`exit_${alias}`]) > 0,
    );
  return applied.stores
    .map((s) => ({ alias: (s.store_alias || s.id_store).toLowerCase(), label: s.store_name }))
    .filter((c) => active(c.alias));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const pad = (n: number): string => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number): string => `${String(y)}-${pad(m)}-${pad(d)}`;
const lastDayOf = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * The period as legacy shows it:
 * hourly `2026-11-01 13` → `01/Nov/2026 13:00:00`; weekly `2026-11 2` (week of the month) →
 * `08/Nov/2026 - 14/Nov/2026 [Week 2]`, clipped to the searched range; monthly `2026-11` → `2026/Nov`;
 * yearly `2026` as is; daily and Compare `2026-11-01` → `01/Nov/2026`. Anything else is shown as sent.
 */
export function periodLabel(raw: string, period: PeriodType, range: { start: string; end: string }): string {
  if (period === 'hourly') {
    const m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2})$/.exec(raw);
    return m?.[1] && m[2] ? `${formatDisplayDate(m[1])} ${pad(Number(m[2]))}:00:00` : raw;
  }
  if (period === 'weekly') {
    const m = /^(\d{4})-(\d{2}) (\d)$/.exec(raw);
    if (!m) return raw;
    const [y, mo, w] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const first = w * 7 - 6;
    let start = ymd(y, mo, first);
    let end = ymd(y, mo, Math.min(first + 6, lastDayOf(y, mo)));
    if (start < range.start) start = range.start;
    if (end > range.end) end = range.end;
    return `${formatDisplayDate(start)} - ${formatDisplayDate(end)} [Week ${String(w)}]`;
  }
  if (period === 'monthly') {
    const m = /^(\d{4})-(\d{2})$/.exec(raw);
    const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
    return m?.[1] && month ? `${m[1]}/${month}` : raw;
  }
  if (period === 'yearly') return raw;
  return formatDisplayDate(raw);
}

/** Raw rows → table rows. All Store reads `total_enter`/`total_exit`. */
export function toRows(
  raw: readonly RawRow[],
  columns: readonly StoreColumn[],
  period: PeriodType,
  range: { start: string; end: string },
): FootfallRow[] {
  return raw.map((r, i) => {
    const sent = String(r.created_at ?? '');
    const values: Record<string, number> = {};
    for (const c of columns) {
      const enter = c.alias === ALL_STORE.alias ? r.total_enter : r[`enter_${c.alias}`];
      const exit = c.alias === ALL_STORE.alias ? r.total_exit : r[`exit_${c.alias}`];
      values[`enter_${c.alias}`] = num(enter);
      values[`exit_${c.alias}`] = num(exit);
    }
    return { id: `${String(i)}:${sent}`, period: sent, date: periodLabel(sent, period, range), values };
  });
}

/** Totals over the whole range, keyed like the row values (All Store from `total_enter`/`total_exit`). */
export function grandTotals(
  totals: Readonly<Record<string, number>>,
  columns: readonly StoreColumn[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of columns) {
    out[`enter_${c.alias}`] = num(c.alias === ALL_STORE.alias ? totals.total_enter : totals[`enter_${c.alias}`]);
    out[`exit_${c.alias}`] = num(c.alias === ALL_STORE.alias ? totals.total_exit : totals[`exit_${c.alias}`]);
  }
  return out;
}

/** Legacy Subtotal: the sum of the rows on the current page. */
export function sumRows(rows: readonly FootfallRow[], columns: readonly StoreColumn[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of columns)
    for (const key of [`enter_${c.alias}`, `exit_${c.alias}`])
      out[key] = rows.reduce((a, r) => a + (r.values[key] ?? 0), 0);
  return out;
}

export function tableColumns(columns: readonly StoreColumn[]): DataColumn[] {
  return [
    { key: 'date', label: 'Date', sortable: true },
    ...columns.flatMap((c): DataColumn[] => [
      { key: `enter_${c.alias}`, label: 'Enter', align: 'end', sortable: true },
      { key: `exit_${c.alias}`, label: 'Exit', align: 'end', sortable: true },
    ]),
  ];
}

export function headerGroups(columns: readonly StoreColumn[]): DataHeaderGroup[] {
  return [{ label: '', span: 1 }, ...columns.map((c) => ({ label: c.label, span: 2 }))];
}

/** Date sorts by the period as sent (chronological); counts by value. */
export const sortValue = (row: FootfallRow, key: string): unknown =>
  key === 'date' ? row.period : (row.values[key] ?? 0);

/** Counts as legacy `price` cells: grouped with '.', no decimals. */
export const cellText = (row: FootfallRow, key: string): string =>
  key === 'date' ? row.date : formatPrice(row.values[key] ?? 0);

export const footRow = (id: string, label: string, values: Record<string, number>): FootfallRow => ({
  id,
  period: '',
  date: label,
  values,
});

/** `Period 01/Nov/2026 - 08/Nov/2026` (legacy chart title). */
export const rangeLabel = (range: { start: string; end: string }, separator = '-'): string =>
  `${formatDisplayDate(range.start)} ${separator} ${formatDisplayDate(range.end)}`;

/**
 * Grouped columns per period in server (chronological) order: Enter and Exit per store, like legacy. With
 * more than MAX_CHART_STORES stores the chart combines them into one Enter and one Exit series; the
 * table keeps every store.
 */
export function chartSpec(rows: readonly FootfallRow[], columns: readonly StoreColumn[]): ChartSpec {
  const categories = rows.map((r) => r.date);
  const pick = (key: string): number[] => rows.map((r) => r.values[key] ?? 0);
  let series: ChartSeries[];
  if (columns.length <= MAX_CHART_STORES) {
    series = columns.flatMap((c) => [
      { name: `(Enter) ${c.label}`, values: pick(`enter_${c.alias}`) },
      { name: `(Exit) ${c.label}`, values: pick(`exit_${c.alias}`) },
    ]);
  } else {
    const sum = (prefix: string): number[] =>
      rows.map((r) => columns.reduce((a, c) => a + (r.values[`${prefix}_${c.alias}`] ?? 0), 0));
    series = [
      { name: `(Enter) All ${String(columns.length)} stores`, values: sum('enter') },
      { name: `(Exit) All ${String(columns.length)} stores`, values: sum('exit') },
    ];
  }
  return { kind: 'bar', categories, series };
}

export interface FootfallBlock {
  key: 'period' | 'compare';
  /** Table heading: `Period 01/Nov/2026 s/d 08/Nov/2026`. */
  heading: string;
  /** Chart title: `Period 01/Nov/2026 - 08/Nov/2026`. */
  chartTitle: string;
  rows: FootfallRow[];
  total: Record<string, number>;
}

/** The period block, plus the compare block with Compare. A block with no rows is left out (legacy). */
export function buildBlocks(
  applied: FootfallFilters,
  response: FootfallResponse,
  columns: readonly StoreColumn[],
): FootfallBlock[] {
  const main = { start: applied.start, end: applied.end };
  const compare = { start: applied.compareStart, end: applied.compareEnd };
  const blocks: FootfallBlock[] = [
    {
      key: 'period',
      heading: `Period ${rangeLabel(main, 's/d')}`,
      chartTitle: `Period ${rangeLabel(main)}`,
      rows: toRows(response.data, columns, applied.period, main),
      total: grandTotals(response.grand_total, columns),
    },
  ];
  if (isCompare(applied)) {
    blocks.push({
      key: 'compare',
      heading: `Period Compare ${rangeLabel(compare, 's/d')}`,
      chartTitle: `Period Compare ${rangeLabel(compare)}`,
      rows: toRows(response.data_compare, columns, applied.period, compare),
      total: grandTotals(response.grand_total_compare, columns),
    });
  }
  return blocks.filter((b) => b.rows.length > 0);
}

/**
 * CSV rows: a header, each block's rows in its table's current order, then its Total. With Compare a first
 * column names the block. Counts are plain numbers.
 */
export function exportRows(
  blocks: readonly { block: FootfallBlock; rows: readonly FootfallRow[] }[],
  columns: readonly StoreColumn[],
): (string | number)[][] {
  const compare = blocks.some((b) => b.block.key === 'compare');
  const keys = columns.flatMap((c) => [`enter_${c.alias}`, `exit_${c.alias}`]);
  const header = [
    ...(compare ? ['Period'] : []),
    'Date',
    ...columns.flatMap((c) => [`${c.label} Enter`, `${c.label} Exit`]),
  ];
  const out: (string | number)[][] = [header];
  for (const { block, rows } of blocks) {
    const lead = compare ? [block.key === 'compare' ? 'Period Compare' : 'Period'] : [];
    for (const r of rows) out.push([...lead, r.date, ...keys.map((k) => r.values[k] ?? 0)]);
    out.push([...lead, 'Total', ...keys.map((k) => block.total[k] ?? 0)]);
  }
  return out;
}
