// Period charts (legacy chart-sales.vue for Order Count, NMV, AUT, AOV, AUR): the periods of the search, and the
// chart for one metric and split. Legacy drew bars (MP) and a growth line on a second axis; v3 charts have one
// value axis, so a card shows either the values (MP and CP bars) or the growth (see ../README.md).

import type { ChartSpec } from '@/ui/chart';
import type { PeriodMetric, PeriodResponse } from '../api/sales-operation';
import type { DateRangeValue, PeriodType } from './filters';

export interface Period {
  /** The jarvis-api key: `YYYY`, `YYYYMM` or `YYYYMMDD`. */
  key: string;
  label: string;
  compareKey: string;
  compareLabel: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** jarvis-api returns at most 25 monthly or yearly periods (MAX_FIELD_PER_PERIOD + 1); daily is not capped. */
const MAX_PERIODS = 25;

const pad = (n: number): string => String(n).padStart(2, '0');

function stepsOf(range: DateRangeValue, type: PeriodType): { key: string; label: string }[] {
  const [sy = 0, sm = 1, sd = 1] = range.start.split('-').map(Number);
  const [ey = 0, em = 1, ed = 1] = range.end.split('-').map(Number);
  const out: { key: string; label: string }[] = [];
  if (type === 'yearly') {
    for (let y = sy; y <= ey && out.length < MAX_PERIODS; y += 1) out.push({ key: String(y), label: String(y) });
  } else if (type === 'monthly') {
    for (let y = sy, m = sm; (y < ey || (y === ey && m <= em)) && out.length < MAX_PERIODS;) {
      out.push({ key: `${String(y)}${pad(m)}`, label: `${MONTHS[m - 1] ?? ''} ${String(y)}` });
      m += 1;
      if (m > 12) [y, m] = [y + 1, 1];
    }
  } else {
    const day = new Date(Date.UTC(sy, sm - 1, sd));
    const last = Date.UTC(ey, em - 1, ed);
    while (day.getTime() <= last) {
      const y = day.getUTCFullYear();
      const m = day.getUTCMonth() + 1;
      const d = day.getUTCDate();
      out.push({ key: `${String(y)}${pad(m)}${pad(d)}`, label: `${pad(d)}/${MONTHS[m - 1] ?? ''}/${String(y)}` });
      day.setUTCDate(d + 1);
    }
  }
  return out;
}

/** MP periods paired with the CP period at the same position (legacy and jarvis-api align by position). */
export function periodList(main: DateRangeValue, compare: DateRangeValue, type: PeriodType): Period[] {
  const mp = stepsOf(main, type);
  const cp = stepsOf(compare, type);
  return mp.map((p, i) => ({
    key: p.key,
    label: p.label,
    compareKey: cp[i]?.key ?? '',
    compareLabel: cp[i]?.label ?? '',
  }));
}

export type SplitBy = 'main_period' | 'platform' | 'store';
export const SPLIT_OPTIONS: readonly { value: SplitBy; label: string }[] = [
  { value: 'main_period', label: 'Main Period (MP)' },
  { value: 'platform', label: 'Platform' },
  { value: 'store', label: 'Store' },
];

export type PeriodView = 'value' | 'growth';

export interface PeriodChartInfo {
  metric: PeriodMetric;
  title: string;
  /** Short name in series names, e.g. "NMV". */
  short: string;
}
export const PERIOD_CHARTS: readonly PeriodChartInfo[] = [
  { metric: 'order', title: 'Order Count', short: 'Order Count' },
  { metric: 'nmv', title: 'Net Merchandise Value (NMV)', short: 'NMV' },
  { metric: 'aut', title: 'Average Unit Transaction (AUT)', short: 'AUT' },
  { metric: 'aov', title: 'Average Order Value (AOV)', short: 'AOV' },
  { metric: 'aur', title: 'Average Unit Revenue (AUR)', short: 'AUR' },
];

const ENTITY_KEY: Record<Exclude<SplitBy, 'main_period'>, string> = {
  platform: 'order_source',
  store: 'offlinestore_store_alias',
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

const textOf = (v: unknown): string => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : '-');

/** Legacy default after each response: Store for an offline business unit, else Platform. */
export const defaultSplit = (offline: boolean): SplitBy => (offline ? 'store' : 'platform');

export interface PeriodChartInput {
  data: PeriodResponse;
  info: PeriodChartInfo;
  split: SplitBy;
  view: PeriodView;
  periods: readonly Period[];
  mainText: string;
  compareText: string;
}

/**
 * One category per entity and period (`"<entity> (<period>)"`; just the period for Main Period). Value: MP and CP
 * bars; Growth: the growth jarvis-api works out (0 when MP or CP is 0, as legacy). Null when there is nothing to plot.
 */
export function periodChart(input: PeriodChartInput): ChartSpec | null {
  const { data, info, split, view, periods } = input;
  const rows = data[split === 'main_period' ? 'mp' : split];
  if (!rows.length || !periods.length) return null;
  const categories: string[] = [];
  const mp: (number | null)[] = [];
  const cp: (number | null)[] = [];
  const growth: (number | null)[] = [];
  for (const row of rows) {
    const entity = split === 'main_period' ? '' : textOf(row[ENTITY_KEY[split]]);
    for (const p of periods) {
      categories.push(entity ? `${entity} (${p.label})` : p.label);
      mp.push(num(row[`${info.metric}_mp_${p.key}`]) ?? 0);
      cp.push(p.compareKey ? (num(row[`${info.metric}_cp_${p.compareKey}`]) ?? 0) : null);
      growth.push(num(row[`${info.metric}_growth_${p.key}`]) ?? 0);
    }
  }
  if (view === 'growth')
    return { kind: 'bar', categories, series: [{ name: `${info.short} Growth (%)`, values: growth }] };
  return {
    kind: 'bar',
    categories,
    series: [
      { name: `${info.short} (MP) ${input.mainText}`, values: mp },
      { name: `${info.short} (CP) ${input.compareText}`, values: cp },
    ],
  };
}

/** Splits with rows (Main Period always). */
export const splitsWithData = (data: { platform: readonly unknown[]; store: readonly unknown[] }): SplitBy[] =>
  SPLIT_OPTIONS.map((o) => o.value).filter((s) => s === 'main_period' || data[s].length > 0);
