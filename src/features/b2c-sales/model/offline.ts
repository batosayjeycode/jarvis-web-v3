// Offline-store widgets (legacy chart-sales.vue `Footfall` and `NPS`, and the Customer Satisfaction pie). They
// load only when the business unit is All or offline; each has its own Period Type, independent of the filter's.

import type { ChartSpec } from '@/ui/chart';
import type { FootfallResponse, NpsResponse } from '../api/sales-operation';
import type { DateRangeValue, PeriodType } from './filters';
import { periodList } from './period';

export type FootfallView = 'footfall' | 'ocr';

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const periodsOf = (main: DateRangeValue, type: PeriodType) => periodList(main, main, type);

/** One category per store and period: store entries (Footfall) or OCR. Null when nothing to plot. */
export function footfallChart(
  data: FootfallResponse,
  type: PeriodType,
  main: DateRangeValue,
  view: FootfallView,
  mainText: string,
): ChartSpec | null {
  const rows = data[type];
  const periods = periodsOf(main, type);
  if (!rows.length || !periods.length) return null;
  const categories: string[] = [];
  const values: (number | null)[] = [];
  for (const r of rows) {
    const store = text(r['offlinestore_store_alias']) || text(r['offlinestore_store_name']) || '-';
    for (const p of periods) {
      categories.push(`${store} (${p.label})`);
      values.push(num(r[view === 'ocr' ? `ocr_${p.key}` : `total_entered_${p.key}`]) ?? 0);
    }
  }
  return {
    kind: 'bar',
    categories,
    series: [{ name: view === 'ocr' ? 'OCR (%)' : `Footfall (MP) ${mainText}`, values }],
  };
}

/** Lines a chart can colour without reusing a colour. */
export const MAX_NPS_STORES = 8;
export const MIN_STORE_SEARCH = 3;

export interface NpsChart {
  spec: ChartSpec | null;
  /** Stores matching the search (all stores without one). */
  matching: number;
}

/**
 * One line per store (`"<name> (<alias>)"`), NPS per period. A search (3+ characters) keeps the stores whose name
 * or alias holds it; the chart shows the 8 with the most responses.
 */
export function npsChart(data: NpsResponse, type: PeriodType, main: DateRangeValue, keyword: string): NpsChart {
  const periods = periodsOf(main, type);
  const k = keyword.trim().toLowerCase();
  const rows = data[type].filter(
    (r) =>
      k.length < MIN_STORE_SEARCH ||
      text(r['offlinestore_store_name']).toLowerCase().includes(k) ||
      text(r['offlinestore_store_alias']).toLowerCase().includes(k),
  );
  if (!rows.length || !periods.length) return { spec: null, matching: rows.length };
  const responses = (r: Record<string, unknown>): number =>
    periods.reduce((t, p) => t + (num(r[`total_response_${p.key}`]) ?? 0), 0);
  const shown = [...rows].sort((a, b) => responses(b) - responses(a)).slice(0, MAX_NPS_STORES);
  return {
    matching: rows.length,
    spec: {
      kind: 'line',
      categories: periods.map((p) => p.label),
      series: shown.map((r) => ({
        name: `${text(r['offlinestore_store_name']) || '-'} (${text(r['offlinestore_store_alias']) || '-'})`,
        values: periods.map((p) => num(r[`nps_${p.key}`])),
      })),
    },
  };
}

const RATINGS: readonly [string, string][] = [
  ['very happy', 'Very Happy'],
  ['happy', 'Happy'],
  ['neutral', 'Neutral'],
  ['angry', 'Angry'],
  ['very angry', 'Very Angry'],
];

/** Responses per rating, Very Happy to Very Angry. Null without responses. */
export function satisfactionChart(data: NpsResponse): ChartSpec | null {
  const count = (rating: string): number =>
    data.satisfaction.find((s) => s.rating.toLowerCase() === rating)?.responses ?? 0;
  const values = RATINGS.map(([r]) => count(r));
  if (values.every((v) => v === 0)) return null;
  return { kind: 'pie', categories: RATINGS.map(([, l]) => l), series: [{ name: 'Responses', values }] };
}
