// Audience Overview (legacy google-services/audience-overview.vue): the Visitors - PageViews chart and four
// tables. Heads are legacy's `startCase` of the keys; `sessions` reads "Unique Session" (DE-12376). No table
// has totals (Most Visited Pages may be a partial view; the others' sessions are not additive).

import type { ChartSpec } from '@/ui/chart';
import type { AudienceReport } from '../api/audience';
import type { GaRow } from '../api/common';
import { gaDateLabel, startCase, toNumber } from './format';
import { numberColumn, textColumn, type GaColumn } from './table';

export const MOST_VISITED_TABLE: readonly GaColumn[] = [
  textColumn('url', 'Url'),
  textColumn('pagetitle', 'Pagetitle'),
  numberColumn('pageviews', 'Pageviews'),
];

export const reportColumns = (report: AudienceReport): GaColumn[] => [
  ...report.textKeys.map((k) => textColumn(k, startCase(k))),
  numberColumn(report.metric, report.metric === 'sessions' ? 'Unique Session' : startCase(report.metric)),
];

/** GA4 sends rows in no particular order: legacy shows them by the metric, highest first (stable). */
export const byMetricDesc = (rows: readonly GaRow[], metric: string): GaRow[] =>
  [...rows].sort((a, b) => toNumber(b[metric]) - toNumber(a[metric]));

/** Two lines, one point per day. */
export function visitorsChart(rows: readonly GaRow[]): ChartSpec {
  return {
    kind: 'line',
    categories: rows.map((r) => gaDateLabel(typeof r.date === 'string' ? r.date : String(r.date ?? ''))),
    series: [
      { name: 'PageViews', values: rows.map((r) => toNumber(r.pageviews)) },
      { name: 'Visitors', values: rows.map((r) => toNumber(r.visitors)) },
    ],
  };
}
