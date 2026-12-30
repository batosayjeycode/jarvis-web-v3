// Report lists, monthly charts and Top tables, reproducing legacy soco/dashboard.vue (`newsfeedTotalDetail`,
// `reviewTotalDetail`, the user detail lists, `buildMonthlySeries`, `defaultProductReport`). Pure functions.

import type { ChartSpec } from '@/ui/chart';
import type { DataColumn } from '@/ui/primitives';
import { formatDecimal, formatPrice, legacyToFixed } from '@/platform/format/number';

/** Counts arrive as strings (Postgres COUNT/SUM) or numbers. */
export type Count = string | number | null;
export type MonthRow = Readonly<Record<string, Count>> & { date?: Count };

export interface NewsfeedReport {
  total_article: Count;
  total_video: Count;
  total_photo: Count;
  total_collection: Count;
  total_vote: Count;
  total_community_article: Count;
  total_non_community_article: Count;
  total_community_video: Count;
  total_non_community_video: Count;
  period_newsfeed: MonthRow[];
}

export interface ReviewReport {
  total_review: Count;
  total_trusted_review: Count;
  total_product_reviewed: Count;
  total_unique_user_reviewing: Count;
  average_review_per_sku: Count;
  period_review: MonthRow[];
}

export interface UserAllTimeReport {
  total_registered_user_all_time: Count;
  total_completed_bp_all_time: Count;
  review_all_time: Count;
}

export interface UserReport {
  total_registered_user: Count;
  total_completed_bp: Count;
  detail_user: MonthRow[];
}

export interface TopRow {
  /** Row key (the rank is unique within a table). */
  id: string;
  rank: number;
  name: string;
  total_review: number;
  average_rating: number;
}

export interface ProductReport {
  product_by_total: TopRow[];
  brand_by_total: TopRow[];
  category_by_total: TopRow[];
}

/** A label/value line of a report list. */
export interface ReportItem {
  label: string;
  value: string;
}

const count = (v: Count | undefined, unit: string): string => `${formatPrice(Number(v) || 0)} ${unit}`;

/** Legacy "All Time Users Report". */
export const allTimeItems = (r: UserAllTimeReport): ReportItem[] => [
  { label: 'Total Registered Users', value: count(r.total_registered_user_all_time, 'User(s)') },
  { label: 'Total Completed Beauty Profile', value: count(r.total_completed_bp_all_time, 'User(s)') },
  { label: 'Total Review', value: count(r.review_all_time, 'Review(s)') },
];

/** Legacy "Users Report" (the searched period). */
export const userItems = (r: UserReport): ReportItem[] => [
  { label: 'Total Registered User', value: count(r.total_registered_user, 'User(s)') },
  { label: 'Total Completed Beauty Profile', value: count(r.total_completed_bp, 'User(s)') },
];

/** Legacy "Newsfeed Report": labels and units exactly as legacy built them from the keys. */
export const newsfeedItems = (r: NewsfeedReport): ReportItem[] => [
  { label: 'Total Article Posted', value: count(r.total_article, 'Article') },
  { label: 'Total Video Posted', value: count(r.total_video, 'Video') },
  { label: 'Total Photo Uploaded', value: count(r.total_photo, 'Photo') },
  { label: 'Total Collection Created', value: count(r.total_collection, 'Collection') },
  { label: 'Total Polling Created', value: count(r.total_vote, 'Polling') },
  { label: 'Article From Community', value: count(r.total_community_article, 'Article') },
  { label: 'Article From Non Community', value: count(r.total_non_community_article, 'Article') },
  { label: 'Video From Community', value: count(r.total_community_video, 'Video') },
  { label: 'Video From Non Community', value: count(r.total_non_community_video, 'Video') },
];

/** Legacy "Review Report"; the average is shown as sent (legacy did not group it). */
export const reviewItems = (r: ReviewReport): ReportItem[] => [
  { label: 'Total Review', value: count(r.total_review, 'Reviews') },
  { label: 'Total Trusted Review', value: count(r.total_trusted_review, 'Reviews') },
  { label: 'Total Product Reviewed', value: count(r.total_product_reviewed, 'Products') },
  { label: 'Total Unique User Reviewing', value: count(r.total_unique_user_reviewing, 'User(s)') },
  { label: 'Average Review Per Sku', value: `${String(r.average_review_per_sku ?? 0)} Reviews` },
];

const MONTHS = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

/** The months of a period, in calendar order: the backend's key (`NOVEMBER 2026`) and a display label (`Nov 2026`). */
export function monthsOf(start: string, end: string): { key: string; label: string }[] {
  const [sy = 0, sm = 1] = start.split('-').map(Number);
  const [ey = 0, em = 1] = end.split('-').map(Number);
  const out: { key: string; label: string }[] = [];
  for (let y = sy, m = sm; y < ey || (y === ey && m <= em); m === 12 ? ((m = 1), (y += 1)) : (m += 1)) {
    const name = MONTHS[m - 1] ?? '';
    out.push({ key: `${name} ${String(y)}`, label: `${name.charAt(0)}${name.slice(1, 3).toLowerCase()} ${String(y)}` });
    if (out.length > 600) break; // a malformed period never loops for long
  }
  return out;
}

/**
 * Legacy `buildMonthlySeries`: one bar per month of the searched period for every series; a month the API sent
 * no row for is 0, so the chart always shows the whole period in calendar order.
 */
export function monthlyChart(
  period: { start: string; end: string },
  rows: readonly MonthRow[],
  series: readonly { name: string; key: string }[],
): ChartSpec {
  const months = monthsOf(period.start, period.end);
  const byMonth = new Map(
    rows.map((r) => [
      String(r.date ?? '')
        .trim()
        .toUpperCase(),
      r,
    ]),
  );
  return {
    kind: 'bar',
    categories: months.map((m) => m.label),
    series: series.map((s) => ({
      name: s.name,
      values: months.map((m) => Number(legacyToFixed(byMonth.get(m.key)?.[s.key] ?? 0)) || 0),
    })),
  };
}

export const USER_SERIES = [
  { name: 'Total Registered', key: 'total_registered' },
  { name: 'Total Completed Bp', key: 'total_completed_bp' },
] as const;
export const NEWSFEED_SERIES = [
  { name: 'Articles', key: 'total_article' },
  { name: 'Video', key: 'total_video' },
  { name: 'Vote', key: 'total_vote' },
  { name: 'Photo Tagging', key: 'total_photo' },
  { name: 'Collection', key: 'total_collection' },
] as const;
export const REVIEW_SERIES = [
  { name: 'Trusted Review', key: 'total_trusted_review' },
  { name: 'General Review', key: 'total_general_review' },
] as const;

export type TopKey = keyof ProductReport;

/** DE-12178: the three "By Review" tables; product and brand side by side, category below. */
export const TOP_TABLES: readonly { key: TopKey; title: string; nameLabel: string }[] = [
  { key: 'product_by_total', title: 'Top Product By Review', nameLabel: 'Product Name' },
  { key: 'brand_by_total', title: 'Top Brand By Review', nameLabel: 'Brand' },
  { key: 'category_by_total', title: 'Top Category By Review', nameLabel: 'Category' },
];

// Rank and the two numbers get fixed widths (their headers' width), so the name takes the rest of the card
// and long product names wrap less.
export const topColumns = (nameLabel: string): DataColumn[] => [
  { key: 'rank', label: 'Rank', align: 'end', sortable: true, width: 76 },
  { key: 'name', label: nameLabel, sortable: true },
  { key: 'total_review', label: 'Total Review', align: 'end', sortable: true, width: 128 },
  { key: 'average_rating', label: 'Average Rating', align: 'end', sortable: true, width: 144 },
];

/** Cell text: Total Review grouped, Average Rating with two decimals (legacy `number`). */
export function topCellText(row: TopRow, key: string): string {
  if (key === 'total_review') return formatPrice(row.total_review);
  if (key === 'average_rating') return formatDecimal(row.average_rating);
  if (key === 'rank') return String(row.rank);
  return row.name;
}

export const topSortValue = (row: TopRow, key: string): string | number =>
  key === 'name'
    ? row.name
    : key === 'rank'
      ? row.rank
      : key === 'total_review'
        ? row.total_review
        : row.average_rating;
