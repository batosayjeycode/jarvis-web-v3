// Net Revenue Growth and Achievement: one group of bars per Sales Summary row (store alias, else platform).
// Legacy mixed amounts and percentages on two axes; v3 shows either the amounts or the percentages.

import type { ChartSpec } from '@/ui/chart';
import type { SummaryRow } from './summary';

export type NrgaView = 'amount' | 'percent';

const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const labelOf = (row: SummaryRow): string =>
  String(row.cells['offlinestore_store_alias'] ?? row.cells['order_platform'] ?? row.cells['order_source'] ?? '-');

export function nrgaChart(
  rows: readonly SummaryRow[],
  view: NrgaView,
  mainText: string,
  compareText: string,
): ChartSpec | null {
  if (!rows.length) return null;
  const categories = rows.map(labelOf);
  const col = (key: string): number[] => rows.map((r) => n(r.cells[key]));
  if (view === 'percent')
    return {
      kind: 'bar',
      categories,
      series: [
        { name: 'Net Revenue Growth (%)', values: col('net_revenue_growth') },
        { name: 'Net Revenue Ach. (%)', values: col('net_revenue_ach') },
      ],
    };
  return {
    kind: 'bar',
    categories,
    series: [
      { name: `Net Revenue (MP) ${mainText}`, values: col('net_revenue_mp') },
      { name: `Net Revenue (CP) ${compareText}`, values: col('net_revenue_cp') },
      { name: 'Net Revenue Target', values: col('net_revenue_target') },
    ],
  };
}
