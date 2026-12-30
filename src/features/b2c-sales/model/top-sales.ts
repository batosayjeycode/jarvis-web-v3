// Top Sales (legacy tableStructureSalesOperationDashboardTopSales / formulaTopSales): brands, default product
// categories or product variants ranked by net revenue; Qty, NMV and Net Revenue always net. Every row arrives
// at once; paging, sorting, the Subtotal and the Filter Option search run locally.

import { isCurrencyColumn, parseAmount, type CurrencyMeta } from '@/platform/format/number';
import type { RankBy } from '../api/sales-operation';

export const RANK_BY_OPTIONS: readonly { value: RankBy; label: string }[] = [
  { value: 'brand', label: 'Brand' },
  { value: 'category', label: 'Default Product Category' },
  { value: 'product', label: 'Product Variant' },
];

export interface TopColumn {
  key: string;
  label: string;
  format: 'text' | 'amount' | 'percent';
  /** Label columns stay pinned. */
  width?: number;
}

const METRICS = [
  { key: 'qty', label: 'Qty' },
  { key: 'nmv', label: 'NMV' },
  { key: 'net_revenue', label: 'Net Revenue' },
] as const;

const metricColumns = (key: string): TopColumn[] => [
  { key, label: 'Amount (MP)', format: 'amount' },
  { key: `${key}_percent`, label: 'Cont. % (MP)', format: 'percent' },
  { key: `${key}_cp`, label: 'Amount (CP)', format: 'amount' },
  { key: `${key}_percent_cp`, label: 'Cont. % (CP)', format: 'percent' },
  { key: `${key}_growth`, label: 'Growth (%)', format: 'percent' },
];

const LABELS: Record<RankBy, TopColumn[]> = {
  brand: [
    { key: 'brand_name', label: 'Brand', format: 'text', width: 180 },
    { key: 'brand_type', label: 'Brand Type', format: 'text', width: 140 },
  ],
  category: [{ key: 'default_category', label: 'Default Product Category', format: 'text', width: 260 }],
  product: [
    { key: 'product_variant', label: 'Product Variant', format: 'text', width: 300 },
    { key: 'brand', label: 'Brand', format: 'text', width: 150 },
  ],
};

export const labelColumns = (rankBy: RankBy): TopColumn[] => LABELS[rankBy];
export const topColumns = (rankBy: RankBy): TopColumn[] => [
  ...LABELS[rankBy],
  ...METRICS.flatMap((m) => metricColumns(m.key)),
];
/** The header row above the columns: the label columns (and No), then Qty, NMV, Net Revenue over 5 each. */
export const topHeaderGroups = (rankBy: RankBy): { label: string; span: number }[] => [
  { label: '', span: LABELS[rankBy].length + 1 },
  ...METRICS.map((m) => ({ label: m.label, span: 5 })),
];

export interface TopRow {
  id: string;
  cells: Record<string, string | number | null>;
  /** Product Variant: reference or barcode, then name and attribute (shown on two lines). */
  variant?: { code: string; name: string };
}

const SUMMED = ['qty', 'qty_cp', 'nmv', 'nmv_cp', 'net_revenue', 'net_revenue_cp'];
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function parseTopRow(raw: Record<string, unknown>, index: number, meta: CurrencyMeta | null): TopRow {
  const cells: Record<string, string | number | null> = {};
  for (const m of METRICS)
    for (const c of metricColumns(m.key))
      cells[c.key] = isCurrencyColumn(meta, c.key) ? parseAmount(raw[c.key], meta) : num(raw[c.key]);
  for (const key of ['brand_name', 'brand_type', 'default_category', 'brand']) cells[key] = text(raw[key]) || null;
  const code = text(raw['reference']) || text(raw['ean_no']);
  const name = [text(raw['product_name']), text(raw['product_attribute'])].filter(Boolean).join(' ');
  const row: TopRow = { id: `t${String(index)}`, cells };
  if (code || name) {
    row.variant = { code: code || '-', name: name || '-' };
    cells['product_variant'] = `${code} ${name}`.trim();
  }
  return row;
}

const growth = (mp: number, cp: number): number => (cp > 0 ? ((mp - cp) / cp) * 100 : 0);
const share = (part: number, total: number): number => (total > 0 ? (part / total) * 100 : 0);

/** Legacy formulaTopSales: sums of the visible rows; growth from the sums; shares of the grand total. */
export function topSubtotal(
  rows: readonly TopRow[],
  grand: Record<string, string | number | null> | null,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of SUMMED) out[key] = rows.reduce((t, r) => t + num(r.cells[key]), 0);
  for (const m of METRICS) {
    const mp = out[m.key] ?? 0;
    const cp = out[`${m.key}_cp`] ?? 0;
    out[`${m.key}_growth`] = growth(mp, cp);
    out[`${m.key}_percent`] = share(mp, num(grand?.[m.key]));
    out[`${m.key}_percent_cp`] = share(cp, num(grand?.[`${m.key}_cp`]));
  }
  return out;
}

// ---- Filter Option: searched in the loaded rows (legacy: 3 characters, 10 matches per group) --------

export interface TopFilterGroup {
  key: string;
  label: string;
}
const GROUPS: Record<RankBy, TopFilterGroup[]> = {
  brand: [
    { key: 'brand_name', label: 'Brand' },
    { key: 'brand_type', label: 'Brand Type' },
  ],
  category: [{ key: 'default_category', label: 'Default Category' }],
  product: [
    { key: 'product_variant', label: 'Product Variant' },
    { key: 'brand', label: 'Brand' },
  ],
};
export const filterGroups = (rankBy: RankBy): TopFilterGroup[] => GROUPS[rankBy];

export interface TopFilterOption {
  /** `<group key>:<value>`. */
  value: string;
  label: string;
  group: string;
}
export const MIN_SEARCH = 3;
const PER_GROUP = 10;

export function searchTopOptions(rows: readonly TopRow[], rankBy: RankBy, keyword: string): TopFilterOption[] {
  const k = keyword.trim().toLowerCase();
  if (k.length < MIN_SEARCH) return [];
  return GROUPS[rankBy].flatMap((g) => {
    const seen = new Set<string>();
    for (const r of rows) {
      const v = r.cells[g.key];
      if (typeof v === 'string' && v.toLowerCase().includes(k)) seen.add(v);
      if (seen.size >= PER_GROUP) break;
    }
    return [...seen].map((v) => ({ value: `${g.key}:${v}`, label: v, group: g.label }));
  });
}

/** Rows matching every group with a selection (any value within a group), like legacy's "Brand: a or b; Brand Type: c". */
export function matchTopFilter(rows: readonly TopRow[], selected: readonly string[]): TopRow[] {
  if (!selected.length) return [...rows];
  const byGroup = new Map<string, Set<string>>();
  for (const s of selected) {
    const at = s.indexOf(':');
    const key = s.slice(0, at);
    byGroup.set(key, (byGroup.get(key) ?? new Set()).add(s.slice(at + 1).toLowerCase()));
  }
  return rows.filter((r) =>
    [...byGroup.entries()].every(([key, values]) => {
      const v = r.cells[key];
      return typeof v === 'string' && values.has(v.toLowerCase());
    }),
  );
}
