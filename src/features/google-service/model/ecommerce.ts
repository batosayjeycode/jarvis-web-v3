// Ecommerce Overview (legacy google-services/ecommerce-overview.vue): the Internal Promotion Views chart and
// the Internal Promotion List table. GA4 has no per-promotion transactions: the API sends items purchased.

import type { ChartSpec } from '@/ui/chart';
import type { GaRow } from '../api/common';
import { formatRate, gaDateLabel, toNumber } from './format';
import { numberColumn, textColumn, type FooterSpec, type GaColumn } from './table';

export const PROMOTION_COLUMNS: readonly GaColumn[] = [
  textColumn('internal_promotion_name', 'Internal Promotion Name'),
  numberColumn('views', 'Views'),
  numberColumn('clicks', 'Clicks'),
  numberColumn('ctr', 'Ctr', formatRate),
  numberColumn('items_purchased', 'Items Purchased'),
  numberColumn('transaction_revenue', 'Revenue'),
];

/** Totals on every number; CTR is re-derived from the summed clicks and views, never summed (legacy objFormula). */
export const PROMOTION_FOOTER: FooterSpec = {
  keys: ['views', 'clicks', 'ctr', 'items_purchased', 'transaction_revenue'],
  derive: (s) => ({ ctr: s.views ? ((s.clicks ?? 0) / s.views) * 100 : 0 }),
};

/** One line, one point per day. */
export function promotionViewsChart(rows: readonly GaRow[]): ChartSpec {
  return {
    kind: 'line',
    categories: rows.map((r) => gaDateLabel(typeof r.date === 'string' ? r.date : String(r.date ?? ''))),
    series: [{ name: 'Internal Promotion Views', values: rows.map((r) => toNumber(r.internalPromotionViews)) }],
  };
}
