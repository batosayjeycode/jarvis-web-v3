// Sales Summary (legacy sales-new.vue `tableStructureSalesOperationDashboard`, `doFetchDataReportType`
// top_platform_store branch, `formulaSalesSummary`, `groupByAndSum`). jarvis-api sends every row
// (`is_no_limit`) and the grand total; paging, sorting, grouping and the subtotal are worked out here.

import { isCurrencyColumn, parseAmount, type CurrencyMeta } from '@/platform/format/number';

export type CellValue = number | string | null;
export interface SummaryRow {
  id: string;
  /** Text columns (platform, store, group values) and numbers. */
  cells: Record<string, CellValue>;
  /** Full store name, shown on the store alias (legacy tooltip). */
  storeName?: string;
}

export type MetricFormat = 'money' | 'count' | 'decimal' | 'percent' | 'date' | 'text';
export interface SummaryColumn {
  key: string;
  label: string;
  format: MetricFormat;
  /** Legacy header tooltip. */
  hint?: string;
  sortable: boolean;
  /** Text columns before the metrics; pinned on the left. */
  label_column?: boolean;
  width?: number;
}

/** Group By options (legacy `B2C_SOD_GROUP_BY_OPTIONS`, menus.js): the last five only for an offline unit. */
export const GROUP_BY_OPTIONS: readonly { value: string; label: string; offlineOnly: boolean }[] = [
  { value: 'business_unit', label: 'Business Unit', offlineOnly: false },
  { value: 'order_source', label: 'Platform', offlineOnly: false },
  { value: 'offlinestore_store_alias', label: 'Store', offlineOnly: true },
  { value: 'province', label: 'Province', offlineOnly: true },
  { value: 'city', label: 'City', offlineOnly: true },
  { value: 'sssg', label: 'Same Store Sales Growth (SSSG)', offlineOnly: true },
  { value: 'store_clustering', label: 'Store Clustering', offlineOnly: true },
];
export const groupByOptions = (offline: boolean): typeof GROUP_BY_OPTIONS =>
  GROUP_BY_OPTIONS.filter((o) => offline || !o.offlineOnly);

const TEXT_WIDTH: Readonly<Record<string, number>> = {
  business_unit: 200,
  province: 200,
  city: 200,
  store_clustering: 200,
  order_source: 200,
  sssg: 150,
  offlinestore_store_alias: 140,
};
const TEXT_LABEL: Readonly<Record<string, string>> = Object.fromEntries(
  GROUP_BY_OPTIONS.map((o) => [o.value, o.value === 'sssg' ? 'SSSG' : o.label]),
);

const MP_HINT = 'Main Period';
/** Metric columns in legacy order. Formats follow legacy's column types. */
const BASE_METRICS: readonly Omit<SummaryColumn, 'sortable'>[] = [
  { key: 'order', label: 'Order', format: 'count' },
  { key: 'qty', label: 'Qty', format: 'count' },
  { key: 'sales', label: 'NMV', format: 'money' },
  { key: 'total_paid', label: 'Total Paid', format: 'money', hint: 'Total customer paid, excluding shipping fee.' },
  { key: 'net_revenue_mp', label: 'Net Revenue (MP)', format: 'money', hint: MP_HINT },
  { key: 'net_revenue_cp', label: 'Net Revenue (CP)', format: 'money', hint: 'Compare Period' },
  {
    key: 'net_revenue_growth',
    label: 'Net Revenue Growth (%)',
    format: 'percent',
    hint: '(Net Revenue (MP) − Net Revenue (CP)) ÷ Net Revenue (CP) × 100%',
  },
  { key: 'net_revenue_target', label: 'Net Revenue Target', format: 'money' },
  {
    key: 'net_revenue_ach',
    label: 'Net Revenue Ach. (%)',
    format: 'percent',
    hint: 'Net Revenue (MP) ÷ Net Revenue Target × 100%',
  },
  { key: 'aut', label: 'AUT', format: 'decimal', hint: 'Average Unit Transaction = quantity of goods ÷ orders' },
  { key: 'asp', label: 'ASP', format: 'money', hint: 'Average Selling Price = NMV ÷ quantity' },
  { key: 'aov', label: 'AOV', format: 'money', hint: 'Average Order Value = Total Paid ÷ orders' },
  { key: 'aur', label: 'AUR', format: 'money', hint: 'Average Unit Revenue = Net Revenue ÷ net quantity' },
  { key: 'ocr', label: 'OCR (%)', format: 'percent' },
];
const OFFLINE_METRICS: readonly Omit<SummaryColumn, 'sortable'>[] = [
  { key: 'opening_date', label: 'Opening Date', format: 'date' },
  { key: 'size_sqm', label: 'Size (SQM)', format: 'count' },
  { key: 'nmv_sqm', label: 'NMV Per SQM', format: 'money' },
  { key: 'net_rev_staff', label: 'Net Rev. Per Staff', format: 'money' },
  { key: 'footfall', label: 'Footfall', format: 'count' },
  { key: 'new_customer_count', label: 'New Cust. Order', format: 'count' },
  { key: 'new_customer_nmv', label: 'New Cust. NMV', format: 'money' },
  { key: 'new_customer_nmv_percentage', label: 'New Cust. NMV (%)', format: 'percent' },
  { key: 'returning_customer_count', label: 'Returning Cust. Order', format: 'count' },
  { key: 'returning_customer_nmv', label: 'Returning Cust. NMV', format: 'money' },
  { key: 'returning_customer_nmv_percentage', label: 'Returning Cust. NMV (%)', format: 'percent' },
  { key: 'guest_customer_count', label: 'Guest Cust. Order', format: 'count' },
  { key: 'guest_customer_nmv', label: 'Guest Cust. NMV', format: 'money' },
  { key: 'guest_customer_nmv_percentage', label: 'Guest Cust. NMV (%)', format: 'percent' },
  { key: 'total_promotor', label: 'Total Promotor', format: 'count', hint: 'Very Happy + Happy' },
  { key: 'total_detractor', label: 'Total Detractor', format: 'count', hint: 'Neutral + Angry + Very Angry' },
  { key: 'total_response', label: 'Total Response', format: 'count', hint: 'Total Promotor + Total Detractor' },
  {
    key: 'net_promotor_score',
    label: 'Net Promotor Score',
    format: 'decimal',
    hint: '(Total Promotor − Total Detractor) ÷ Total Response × 100',
  },
  {
    key: 'response_rate',
    label: 'Response Rate (%)',
    format: 'percent',
    hint: 'Total Response ÷ net orders (regardless of filters) × 100',
  },
];
/** Legacy `listExceptSort`. */
const NOT_SORTABLE = new Set([
  'ocr',
  'footfall',
  'new_customer_count',
  'new_customer_nmv',
  'new_customer_nmv_percentage',
  'returning_customer_count',
  'returning_customer_nmv',
  'returning_customer_nmv_percentage',
  'guest_customer_count',
  'guest_customer_nmv',
  'guest_customer_nmv_percentage',
  'total_promotor',
  'total_detractor',
  'total_response',
  'net_promotor_score',
  'response_rate',
]);

const OCR_HINT = {
  offline: 'Order Conversion Rate (offline) = orders ÷ footfall (enter)',
  online: 'Order Conversion Rate (online) = customers ÷ Google Analytics users',
  all: 'Order Conversion Rate: offline = orders ÷ footfall (enter); online = customers ÷ Google Analytics users',
};

export interface ColumnContext {
  offline: boolean;
  online: boolean;
  groupBy: readonly string[];
  mainPeriod: string;
  comparePeriod: string;
}

/** The table's columns: the label column(s), then the metrics (legacy order). */
export function summaryColumns(ctx: ColumnContext): SummaryColumn[] {
  const labels = ctx.groupBy.length ? ctx.groupBy : [ctx.offline ? 'offlinestore_store_alias' : 'order_source'];
  const head: SummaryColumn[] = labels.map((key) => ({
    key,
    label: TEXT_LABEL[key] ?? key,
    format: 'text',
    sortable: true,
    label_column: true,
    width: TEXT_WIDTH[key] ?? 160,
  }));
  const metrics = [...BASE_METRICS, ...(ctx.offline ? OFFLINE_METRICS : [])].map((m) => {
    let hint = m.hint;
    if (m.key === 'net_revenue_mp') hint = `Main Period: ${ctx.mainPeriod}`;
    if (m.key === 'net_revenue_cp') hint = `Compare Period: ${ctx.comparePeriod}`;
    if (m.key === 'ocr') hint = ctx.offline ? OCR_HINT.offline : ctx.online ? OCR_HINT.online : OCR_HINT.all;
    return { ...m, ...(hint ? { hint } : {}), sortable: !NOT_SORTABLE.has(m.key) };
  });
  return [...head, ...metrics];
}

/** Every number the subtotal and grouping add up (ratios are worked out again from these). */
const SUMMED = [
  'order',
  'order_net',
  'qty',
  'qty_net',
  'sales',
  'total_paid',
  'net_revenue_mp',
  'net_revenue_cp',
  'net_revenue_target',
  'unique_customer_purchase',
  'value_order',
  'size_sqm',
  'total_staff',
  'nmv_sqm',
  'net_rev_staff',
  'footfall',
  'new_customer_count',
  'new_customer_nmv',
  'returning_customer_count',
  'returning_customer_nmv',
  'guest_customer_count',
  'guest_customer_nmv',
  'total_promotor',
  'total_detractor',
  'total_response',
] as const;
const TEXT_KEYS = new Set([
  'order_source',
  'order_platform',
  'business_unit',
  'offlinestore_store_alias',
  'offlinestore_store_name',
  'province',
  'city',
  'sssg',
  'store_clustering',
  'opening_date',
]);

const STORE_CLUSTERING: Readonly<Record<string, string>> = {
  teamwork: 'Teamwork',
  positivity: 'Positivity',
  agile: 'Agile',
  ownership: 'Ownership',
  be_fast: 'Be Fast',
  continuous_improvement: 'Continuous Improvement',
  not_specified: 'Not Specified',
};

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** One API row → a table row: numbers parsed (money with its cents), texts kept (legacy transform). */
export function parseSummaryRow(raw: Record<string, unknown>, index: number, meta: CurrencyMeta | null): SummaryRow {
  const cells: Record<string, CellValue> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (TEXT_KEYS.has(key))
      cells[key] = (typeof value === 'string' && value !== '') || typeof value === 'number' ? String(value) : null;
    else if (isCurrencyColumn(meta, key)) cells[key] = parseAmount(value, meta);
    else if (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(+value)))
      cells[key] = num(value);
  }
  const clustering = cells.store_clustering;
  if (typeof clustering === 'string') cells.store_clustering = STORE_CLUSTERING[clustering] ?? clustering;
  cells.order_source ??= typeof cells.order_platform === 'string' ? cells.order_platform : null;
  const storeName = typeof raw.offlinestore_store_name === 'string' ? raw.offlinestore_store_name : undefined;
  return { id: String(index), cells, ...(storeName ? { storeName } : {}) };
}

const ratio = (a: number, b: number, scale = 1): number => (b > 0 ? (a / b) * scale : 0);

/** Legacy `formulaSalesSummary`: the ratios of a row of sums. */
export function withRatios(c: Record<string, CellValue>, round: (v: number) => number): Record<string, CellValue> {
  const v = (k: string) => num(c[k]);
  return {
    ...c,
    net_revenue_growth: ratio(v('net_revenue_mp') - v('net_revenue_cp'), v('net_revenue_cp'), 100),
    net_revenue_ach: ratio(v('net_revenue_mp'), v('net_revenue_target'), 100),
    aut: ratio(v('qty'), v('order')),
    asp: round(ratio(v('sales'), v('qty'))),
    aov: round(ratio(v('total_paid'), v('order'))),
    aur: round(ratio(v('net_revenue_mp'), v('qty_net'))),
    ocr: ratio(v('value_order'), v('footfall'), 100),
    new_customer_nmv_percentage: ratio(v('new_customer_nmv'), v('sales'), 100),
    returning_customer_nmv_percentage: ratio(v('returning_customer_nmv'), v('sales'), 100),
    guest_customer_nmv_percentage: ratio(v('guest_customer_nmv'), v('sales'), 100),
    net_promotor_score: ratio(v('total_promotor') - v('total_detractor'), v('total_response'), 100),
    response_rate: ratio(v('total_response'), v('order_net'), 100),
  };
}

function sumCells(rows: readonly SummaryRow[]): Record<string, CellValue> {
  const out: Record<string, CellValue> = {};
  for (const key of SUMMED) out[key] = rows.reduce((t, r) => t + num(r.cells[key]), 0);
  return out;
}

/** The subtotal of the visible rows (legacy `doSubTotalCalc`). */
export const subtotalOf = (rows: readonly SummaryRow[], round: (v: number) => number): Record<string, CellValue> =>
  withRatios(sumCells(rows), round);

/** Rows grouped by the Group By keys, in first-seen order, with sums and ratios (legacy `groupByAndSum`). */
export function groupRows(
  rows: readonly SummaryRow[],
  keys: readonly string[],
  round: (v: number) => number,
): SummaryRow[] {
  if (!keys.length) return [...rows];
  const groups = new Map<string, SummaryRow[]>();
  for (const row of rows) {
    const id = keys.map((k) => String(row.cells[k] ?? '-')).join('\u0000');
    const list = groups.get(id);
    if (list) list.push(row);
    else groups.set(id, [row]);
  }
  return [...groups.entries()].map(([id, list]) => {
    const first = list[0] as SummaryRow;
    const labels = Object.fromEntries(keys.map((k) => [k, first.cells[k] ?? '-']));
    return { id: `g:${id}`, cells: { ...withRatios(sumCells(list), round), ...labels } };
  });
}

/** The grand total row from `data_footer.grand_total` (computed by jarvis-api). */
export function parseGrandTotal(raw: unknown, meta: CurrencyMeta | null): Record<string, CellValue> | null {
  if (typeof raw !== 'object' || raw === null) return null;
  return parseSummaryRow(raw as Record<string, unknown>, 0, meta).cells;
}
