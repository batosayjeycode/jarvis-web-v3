// Order Value Distribution: orders per value range (the ranges come from the OVD matrix). Legacy drew one pie
// with a slice per period × range; v3 draws one stacked bar per period, platform or store, a segment per range,
// so periods stay comparable (see ../README.md).

import type { ChartSpec } from '@/ui/chart';
import type { OvdResponse } from '../api/sales-operation';
import type { PeriodType } from './filters';
import type { SplitBy } from './period';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Segments a chart can colour without reusing a colour; the rest fold into "Other". */
const MAX_RANGES = 8;

/** `order_date` as legacy shows it: `DD/MMM/YYYY`, `MMM YYYY` or `YYYY`. */
export function ovdPeriodLabel(value: string, type: PeriodType): string {
  const [y = '', m = '', d = ''] = value.slice(0, 10).split('-');
  const month = MONTHS[Number(m) - 1];
  if (type === 'yearly' || !month) return y || value;
  if (type === 'monthly') return `${month} ${y}`;
  return d ? `${d}/${month}/${y}` : `${month} ${y}`;
}

/** Stacked bars of order counts; ranges in the order jarvis-api lists them. Null when there is nothing to plot. */
export function ovdChart(data: OvdResponse, split: SplitBy, periodType: PeriodType): ChartSpec | null {
  const rows = data[split === 'main_period' ? 'mp' : split];
  if (!rows.length) return null;
  const label = (entity: string): string => (split === 'main_period' ? ovdPeriodLabel(entity, periodType) : entity);
  const categories = [...new Set(rows.map((r) => label(r.entity)))];
  const ranges = [...new Set(rows.map((r) => r.range))];
  const kept = ranges.length > MAX_RANGES ? ranges.slice(0, MAX_RANGES - 1) : ranges;
  const names = ranges.length > MAX_RANGES ? [...kept, 'Other'] : kept;
  const index = new Map(categories.map((c, i) => [c, i]));
  const values = names.map(() => categories.map(() => 0));
  for (const r of rows) {
    const s = kept.includes(r.range) ? kept.indexOf(r.range) : names.length - 1;
    const c = index.get(label(r.entity)) ?? 0;
    const series = values[s];
    if (series) series[c] = (series[c] ?? 0) + r.orders;
  }
  return {
    kind: 'bar',
    stacked: true,
    categories,
    series: names.map((name, i) => ({ name, values: values[i] ?? [] })),
  };
}
