// Sales Contribution cards (legacy chart-sales-contribution.vue): each card shows one element (order count, qty,
// NMV, net revenue, OCR, or orders by a customer or order attribute) split by Main Period, Platform or Store, as
// a pie or bars. Cards can be duplicated; their state lives in `arr_duplicate_sales_contribution` (legacy JSON).

import type { ChartSpec } from '@/ui/chart';
import type { SplitRows } from '../api/sales-operation';
import type { PeriodType } from './filters';
import { ovdPeriodLabel } from './ovd';
import type { SplitBy } from './period';

export type ElementFormat = 'count' | 'money' | 'percent';

export interface ContributionElement {
  value: string;
  label: string;
  /** `contributions`: the shared /sales-contributions response; else the /visual-insights `split_element`. */
  source: string;
  /** The value field (orders for every visual insight). */
  field: string;
  /** Visual insights: the attribute column the orders are split by. */
  attribute?: string;
  format: ElementFormat;
}

export const ELEMENTS: readonly ContributionElement[] = [
  { value: 'order', label: 'Order Count', source: 'contributions', field: 'order', format: 'count' },
  {
    value: 'order_customer_age_range',
    label: 'Order Count (Customer Age Range)',
    source: 'age',
    field: 'order',
    attribute: 'age',
    format: 'count',
  },
  {
    value: 'order_customer_gender',
    label: 'Order Count (Customer Gender)',
    source: 'gender',
    field: 'order',
    attribute: 'gender',
    format: 'count',
  },
  {
    value: 'order_province',
    label: 'Order Count (Province)',
    source: 'province',
    field: 'order',
    attribute: 'province_name',
    format: 'count',
  },
  {
    value: 'order_city',
    label: 'Order Count (City)',
    source: 'city',
    field: 'order',
    attribute: 'city_name',
    format: 'count',
  },
  {
    value: 'order_weekday_vs_weekend',
    label: 'Order Count (Weekday vs Weekend)',
    source: 'week_type',
    field: 'order',
    attribute: 'week_type',
    format: 'count',
  },
  // jarvis-api names the column `hour_distributions` (legacy read `hour_distribution` and showed "undefined").
  {
    value: 'order_24_hours_distribution',
    label: 'Order Count (24 Hours Distribution)',
    source: 'hour_distribution',
    field: 'order',
    attribute: 'hour_distributions',
    format: 'count',
  },
  {
    value: 'order_payment_method',
    label: 'Order Count (Payment Method)',
    source: 'payment_method',
    field: 'order',
    attribute: 'payment_name',
    format: 'count',
  },
  { value: 'qty', label: 'Qty', source: 'contributions', field: 'qty', format: 'count' },
  { value: 'nmv', label: 'NMV', source: 'contributions', field: 'nmv', format: 'money' },
  { value: 'net_revenue', label: 'Net Revenue', source: 'contributions', field: 'net_revenue', format: 'money' },
  { value: 'net_rev_', label: 'Net Revenue (Brand Type)', source: 'contributions', field: 'net_rev_', format: 'money' },
  { value: 'ocr', label: 'Order Conversion Rate (OCR)', source: 'contributions', field: 'ocr', format: 'percent' },
];
export const elementOf = (value: string): ContributionElement =>
  ELEMENTS.find((e) => e.value === value) ?? (ELEMENTS[0] as ContributionElement);

export interface ContributionCard {
  element: string;
  split: SplitBy;
  pie: boolean;
}
export const defaultCard = (offline: boolean): ContributionCard => ({
  element: 'order',
  split: offline ? 'store' : 'platform',
  pie: true,
});

const SPLITS: readonly SplitBy[] = ['main_period', 'platform', 'store'];

/** `arr_duplicate_sales_contribution` → cards; null when missing or unreadable. */
export function cardsFromQuery(value: unknown): ContributionCard[] | null {
  const text = Array.isArray(value) ? (value as unknown[])[0] : value;
  if (typeof text !== 'string' || !text) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return null;
    const cards = parsed.flatMap((c: unknown): ContributionCard[] => {
      if (typeof c !== 'object' || c === null) return [];
      const r = c as Record<string, unknown>;
      const element = ELEMENTS.find((e) => e.value === r['split_element_sales_contribution'])?.value ?? 'order';
      const split = SPLITS.find((s) => s === r['split_by_sales_contribution']) ?? 'platform';
      return [{ element, split, pie: r['is_pie'] !== false }];
    });
    return cards.length ? cards : null;
  } catch {
    return null;
  }
}

/** Cards → the legacy JSON. */
export const cardsToQuery = (cards: readonly ContributionCard[]): string =>
  JSON.stringify(
    cards.map((c) => ({
      split_by_sales_contribution: c.split,
      split_element_sales_contribution: c.element,
      is_pie: c.pie,
    })),
  );

const AGE: Record<string, string> = {
  below_17: 'Below 17',
  between_17_20: '17–20',
  between_21_25: '21–25',
  between_26_30: '26–30',
  between_31_35: '31–35',
  between_36_40: '36–40',
  between_41_45: '41–45',
  above_45: 'Above 45',
  age_other: 'Unknown age',
};
const capital = (s: string): string => (s[0] ?? '').toUpperCase() + s.slice(1);
const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

/** A readable attribute value: age bands, `HH:00`, capitalised gender and week type. */
export function attributeLabel(attribute: string, value: unknown): string {
  const v = text(value);
  if (!v) return 'Unknown';
  if (attribute === 'age') return AGE[v] ?? v;
  if (attribute === 'hour_distributions') return `${v.padStart(2, '0')}:00`;
  if (attribute === 'gender' || attribute === 'week_type') return capital(v);
  return v;
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Slices a pie colours without reusing a colour; the rest add up in "Other". */
const MAX_SLICES = 8;

export interface Point {
  name: string;
  value: number;
}

/** The points of a card: one per row (two for Net Revenue by brand type), named like legacy. */
export function contributionPoints(
  data: SplitRows,
  element: ContributionElement,
  split: SplitBy,
  periodType: PeriodType,
): Point[] {
  const rows = data[split === 'main_period' ? 'mp' : split];
  const where = (r: Record<string, unknown>): string =>
    split === 'main_period'
      ? ovdPeriodLabel(text(r['period']), periodType)
      : text(r[split === 'platform' ? 'order_source' : 'offlinestore_store_alias']) || '-';
  return rows.flatMap((r) => {
    if (element.field === 'net_rev_')
      return [
        { name: `${where(r)} (Internal)`, value: num(r['net_rev_internal']) },
        { name: `${where(r)} (External)`, value: num(r['net_rev_external']) },
      ];
    const name = element.attribute
      ? `${attributeLabel(element.attribute, r[element.attribute])} (${where(r)})`
      : where(r);
    return [{ name, value: num(r[element.field]) }];
  });
}

/** Pie: the largest slices (8 at most, the rest in "Other"); bars: every point in order. Null when nothing to plot. */
export function contributionChart(points: readonly Point[], pie: boolean, seriesName: string): ChartSpec | null {
  if (!points.length || points.every((p) => p.value === 0)) return null;
  if (!pie)
    return {
      kind: 'bar',
      categories: points.map((p) => p.name),
      series: [{ name: seriesName, values: points.map((p) => p.value) }],
    };
  const sorted = [...points].filter((p) => p.value > 0).sort((a, b) => b.value - a.value);
  const shown = sorted.length > MAX_SLICES ? sorted.slice(0, MAX_SLICES - 1) : sorted;
  const rest = sorted.slice(shown.length).reduce((t, p) => t + p.value, 0);
  const slices = rest > 0 ? [...shown, { name: 'Other', value: rest }] : shown;
  return {
    kind: 'pie',
    categories: slices.map((p) => p.name),
    series: [{ name: seriesName, values: slices.map((p) => p.value) }],
  };
}
