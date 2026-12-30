// The report's two views (legacy all-sociolla/search-report.vue): the top keywords table and the line chart of
// searches per period for those keywords.

import { formatDisplayDate } from '@/platform/format/date-presets';
import { formatDecimal, formatPrice } from '@/platform/format/number';
import type { DataColumn } from '@/ui/primitives';
import { MAX_SERIES, type ChartSpec } from '@/ui/chart';
import type { Per } from './filters';

/** One row of the top keywords table (`list_report`). */
export interface KeywordRow {
  id: string;
  /** Position in the API's order (most searched first): legacy "No" on the unsorted table. */
  rank: number;
  keyword: string;
  total_search: number;
  total_clicked: number;
  /** % of searches that clicked a suggestion, rounded to 2 places (legacy `toFixed`). */
  percent: number;
}

/** One keyword's searches in one period (`timeline_report`); `per` is the API's period text. */
export interface TimelineRow {
  per: string;
  keyword: string;
  total_search: number;
}

export interface SearchReport {
  rows: KeywordRow[];
  timeline: TimelineRow[];
}

export const KEYWORD_COLUMNS: DataColumn[] = [
  { key: 'rank', label: 'No', align: 'end', width: 56 },
  { key: 'keyword', label: 'Keyword', sortable: true },
  { key: 'total_clicked', label: 'Total Clicked', align: 'end', sortable: true, width: 120 },
  { key: 'total_search', label: 'Total Search', align: 'end', sortable: true, width: 116 },
  { key: 'percent', label: '% Clicked', align: 'end', sortable: true, width: 104 },
];

export function keywordCellText(row: KeywordRow, key: string): string {
  if (key === 'rank') return String(row.rank);
  if (key === 'keyword') return row.keyword;
  if (key === 'percent') return formatDecimal(row.percent);
  if (key === 'total_search' || key === 'total_clicked') return formatPrice(row[key]);
  return '';
}

/** Sort values: the keyword as text (legacy `String` compare), numbers as numbers. */
export function keywordSortValue(row: KeywordRow, key: string): string | number {
  if (key === 'keyword') return row.keyword;
  if (key === 'total_search' || key === 'total_clicked' || key === 'percent' || key === 'rank') return row[key];
  return '';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number): string => String(n).padStart(2, '0');

/** A period: a sortable key (`2026-12-01`, `2026-12`, `2026`) and its label (legacy `formatTimelinePer`). */
export interface Period {
  key: string;
  label: string;
}

/**
 * The API's period text → a period. dim_calendar writes days as `DD-MMM-YYYY` and months as `MMM-YYYY`; legacy
 * shows them as `DD/MMM/YYYY` and `YYYY/MMM`. Unknown text gives null.
 */
export function parsePeriod(raw: string, per: Per): Period | null {
  const text = raw.trim();
  if (per === 'yearly') return /^\d{4}$/.test(text) ? { key: text, label: text } : null;
  if (per === 'monthly') {
    const m = /^([A-Za-z]{3})-(\d{4})$/.exec(text);
    const month = m ? MONTHS.findIndex((x) => x.toLowerCase() === m[1]?.toLowerCase()) : -1;
    if (!m || month < 0) return null;
    return { key: `${m[2] ?? ''}-${pad(month + 1)}`, label: `${m[2] ?? ''}/${MONTHS[month] ?? ''}` };
  }
  const d = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(text);
  const month = d ? MONTHS.findIndex((x) => x.toLowerCase() === d[2]?.toLowerCase()) : -1;
  if (!d || month < 0) return null;
  const key = `${d[3] ?? ''}-${pad(month + 1)}-${pad(Number(d[1]))}`;
  return { key, label: formatDisplayDate(key) };
}

/** Every period from `start` to `end` (inclusive `yyyy-MM-dd`), so a period without searches still shows as 0. */
export function periodsOf(start: string, end: string, per: Per): Period[] {
  const out: Period[] = [];
  const [sy, sm] = [Number(start.slice(0, 4)), Number(start.slice(5, 7))];
  const [ey, em] = [Number(end.slice(0, 4)), Number(end.slice(5, 7))];
  if (per === 'yearly') {
    for (let y = sy; y <= ey; y += 1) out.push({ key: String(y), label: String(y) });
    return out;
  }
  if (per === 'monthly') {
    for (let y = sy, m = sm; y < ey || (y === ey && m <= em); m === 12 ? ((m = 1), (y += 1)) : (m += 1)) {
      out.push({ key: `${String(y)}-${pad(m)}`, label: `${String(y)}/${MONTHS[m - 1] ?? ''}` });
    }
    return out;
  }
  const day = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (day <= last) {
    const key = day.toISOString().slice(0, 10);
    out.push({ key, label: formatDisplayDate(key) });
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

export interface TimelineChart {
  spec: ChartSpec;
  /** Keywords drawn (the most searched, at most MAX_SERIES) and how many the timeline had. */
  shown: number;
  total: number;
}

/**
 * Legacy chart: one line per keyword, most searched first, every period of the search (0 where a keyword had
 * none). A chart draws at most MAX_SERIES lines; the table lists every keyword. If the API's period text is not
 * recognised, the periods are the API's own, in its order.
 */
export function timelineChart(
  timeline: readonly TimelineRow[],
  range: { start: string; end: string; per: Per },
): TimelineChart | null {
  if (!timeline.length) return null;
  const parsed = timeline.map((row) => ({ row, period: parsePeriod(row.per, range.per) }));
  const known = parsed.every((p) => p.period !== null);
  const periods: Period[] = known
    ? periodsOf(range.start, range.end, range.per)
    : [...new Map(timeline.map((r) => [r.per, { key: r.per, label: r.per }])).values()];
  const keyOf = (p: (typeof parsed)[number]): string => (known && p.period ? p.period.key : p.row.per);

  const totals = new Map<string, number>();
  const cells = new Map<string, number>();
  for (const p of parsed) {
    totals.set(p.row.keyword, (totals.get(p.row.keyword) ?? 0) + p.row.total_search);
    const cell = `${p.row.keyword}\u0000${keyOf(p)}`;
    cells.set(cell, (cells.get(cell) ?? 0) + p.row.total_search);
  }
  const keywords = [...totals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  const drawn = keywords.slice(0, MAX_SERIES);
  return {
    spec: {
      kind: 'line',
      categories: periods.map((p) => p.label),
      series: drawn.map((k) => ({ name: k, values: periods.map((p) => cells.get(`${k}\u0000${p.key}`) ?? 0) })),
    },
    shown: drawn.length,
    total: keywords.length,
  };
}
