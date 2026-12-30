// User Logs tab (legacy permission.vue `section=user-logs`, tableStructureUserLogs): filters, rows, cells and
// the summaries shown under the table.
//
// Legacy rules kept:
//   - Timestamp From and To are required; the form starts at the first day of this month 00:00 → today 23:59
//     (legacy used the same period when the URL had none).
//   - "CSV Download Size" needs Action to be a download (legacy: Action must contain "download"). `<N` and `>N`
//     mean smaller / larger than N KB; a plain number is exact.
// Changed: Action is a choice of the five values the API stores, matched exactly (legacy: a text box matched
// any part, or exactly with `action=<value>`); a legacy link's Action is mapped onto the choice.

import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';
import type { ChartSpec } from '@/ui/chart';
import type { DataColumn } from '@/ui/primitives';
import { dateFromKey, dateToKey, filterOf, invalidReason, type FilterField, type FilterValues } from './filters';
import { formatCountryDate } from './rows';

export const LOG_ACTIONS = [
  { value: 'view_page', label: 'View page' },
  { value: 'url_track', label: 'URL track' },
  { value: 'pre_download_csv', label: 'Pre download CSV' },
  { value: 'download_csv', label: 'Download CSV' },
  { value: 'upload', label: 'Upload' },
] as const;
const ACTION_VALUES: readonly string[] = LOG_ACTIONS.map((a) => a.value);
const DOWNLOAD_ACTIONS = ['download_csv', 'pre_download_csv'];

/** A legacy Action text (`download_csv`, `action=download_csv`, or a part such as `track`) as one choice. */
export function actionFromUrl(raw: string): string {
  const value = (raw.includes('=') ? raw.split('=').slice(1).join('=') : raw).trim().toLowerCase();
  if (!value) return '';
  if (ACTION_VALUES.includes(value)) return value;
  const matches = ACTION_VALUES.filter((a) => a.includes(value));
  return matches.length === 1 ? (matches[0] ?? '') : '';
}

export const LOG_FILTERS: readonly FilterField[] = [
  { key: 'created_at', label: 'Timestamp', kind: 'datetime', required: true },
  { key: 'user_name', label: 'User Name', kind: 'text' },
  { key: 'user_role', label: 'User Role', kind: 'text' },
  { key: 'action', label: 'Action', kind: 'choice', options: LOG_ACTIONS, fromUrl: actionFromUrl },
  { key: 'url', label: 'URL Accessed', kind: 'text' },
  { key: 'filesize', label: 'CSV Download Size (KB)', kind: 'text', placeholder: 'e.g. 500, <100, >1000' },
];
/** Fields the generic builder handles; the size has its own rule. */
const GENERIC = LOG_FILTERS.filter((f) => f.key !== 'filesize');

const pad = (n: number): string => String(n).padStart(2, '0');

/** The form's starting period in the country's zone: this month's first day 00:00 → today 23:59. */
export function defaultLogValues(now: Date, timeZone: string): FilterValues {
  const t = new TZDate(now.getTime(), timeZone);
  const month = `${String(t.getFullYear())}-${pad(t.getMonth() + 1)}`;
  return {
    [dateFromKey('created_at')]: `${month}-01T00:00`,
    [dateToKey('created_at')]: `${month}-${pad(t.getDate())}T23:59`,
  };
}

type SizeRule = { ok: true; value: number | { $lt: number } | { $gt: number } } | { ok: false; reason: string };

/** Legacy filesize rule: digits only, `<` / `>` before a positive number for a range. */
export function sizeRule(raw: string): SizeRule {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return { ok: false, reason: 'CSV Download Size must contain a number.' };
  const n = Number.parseInt(digits, 10);
  if (raw.includes('<') && n > 0) return { ok: true, value: { $lt: n } };
  if (raw.includes('>') && n > 0) return { ok: true, value: { $gt: n } };
  return { ok: true, value: n };
}

export function logsInvalidReason(values: FilterValues): string | null {
  const generic = invalidReason(LOG_FILTERS, values);
  if (generic) return generic;
  const size = (values.filesize ?? '').trim();
  if (!size) return null;
  if (!DOWNLOAD_ACTIONS.includes(values.action ?? '')) {
    return 'To filter by CSV Download Size, choose a download Action first.';
  }
  const rule = sizeRule(size);
  return rule.ok ? null : rule.reason;
}

/** The API filter (validate with logsInvalidReason first). */
export function logsFilterOf(values: FilterValues, timeZone: string): Record<string, unknown> {
  const filter = filterOf(GENERIC, values, timeZone);
  const size = (values.filesize ?? '').trim();
  if (size) {
    const rule = sizeRule(size);
    if (rule.ok) filter.filesize = rule.value;
  }
  return filter;
}

export interface LogRow {
  /** Mongo `_id`. */
  id: string;
  created_at: string;
  user_name: string;
  user_role: string;
  action: string;
  url: string;
  /** KB; null when not recorded. */
  filesize: number | null;
  fileurl: string;
}

export const LOG_COLUMNS: readonly DataColumn[] = [
  { key: 'created_at', label: 'Timestamp', sortable: true, width: 168 },
  { key: 'user_name', label: 'User Name', sortable: true },
  { key: 'user_role', label: 'User Role', sortable: true },
  { key: 'action', label: 'Action', sortable: true },
  { key: 'url', label: 'URL Accessed', sortable: true, width: 320 },
  { key: 'payload', label: 'Payload', width: 280 },
  { key: 'filesize', label: 'CSV Download Size (KB)', sortable: true, align: 'end' },
];

/** Legacy shows a link only for these actions (the URL a user opened, or the report a CSV came from). */
export const linksUrl = (row: LogRow): boolean => row.action === 'url_track' || row.action === 'pre_download_csv';
/** A recorded download whose file can still be opened. */
export const hasFile = (row: LogRow): boolean => row.filesize !== null && row.filesize > 0 && row.fileurl !== '';

/** The query parameters of the URL a user opened, in order (legacy "Payload"). */
export function payloadOf(url: string): [string, string][] {
  const query = url.split('?')[1];
  if (!query) return [];
  try {
    return [...new URLSearchParams(query.split('#')[0]).entries()];
  } catch {
    return [];
  }
}

const fmt = (n: number): string => n.toLocaleString('en-US');

export function logCellText(row: LogRow, key: string, timeZone: string): string {
  switch (key) {
    case 'created_at':
      return formatCountryDate(row.created_at, timeZone);
    case 'filesize':
      return row.filesize === null ? '' : fmt(row.filesize);
    case 'payload':
      return payloadOf(row.url)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
    case 'user_name':
    case 'user_role':
    case 'action':
    case 'url':
      return row[key];
    default:
      return '';
  }
}

// ---- Summaries (the statistics endpoints, over the searched period) ----

export interface UrlCount {
  url: string;
  count: number;
}
export interface UrlOutcome {
  url: string;
  success: number;
  failed: number;
}

/** Legacy getUrlTrackLabel: the path without the leading slash, with its `section` as `[Section:x]`. */
export function pageLabel(url: string, withSection: boolean): string {
  try {
    const { pathname, searchParams } = new URL(url, 'https://jarvis.invalid');
    const path = pathname.replace(/^\//, '') || url;
    const section = withSection ? searchParams.get('section') : null;
    return section ? `${path}[Section:${section}]` : path;
  } catch {
    return url;
  }
}

export const TOP_PAGES = 10;

export interface Ranked<T> {
  rows: T[];
  /** Pages beyond the top ones. */
  others: number;
}

/** url_track counts by page (and section), highest first, top TOP_PAGES. */
export function rankVisits(rows: readonly UrlCount[]): Ranked<UrlCount> {
  const grouped = new Map<string, number>();
  for (const r of rows) {
    const label = pageLabel(r.url, true);
    grouped.set(label, (grouped.get(label) ?? 0) + r.count);
  }
  const all = [...grouped].map(([url, count]) => ({ url, count })).sort((a, b) => b.count - a.count);
  return { rows: all.slice(0, TOP_PAGES), others: Math.max(0, all.length - TOP_PAGES) };
}

/** download_csv outcomes by page, most failures first (then successes; legacy User Logs Chart order). */
export function rankDownloads(rows: readonly UrlOutcome[]): Ranked<UrlOutcome> {
  const grouped = new Map<string, UrlOutcome>();
  for (const r of rows) {
    const label = pageLabel(r.url, false);
    const g = grouped.get(label) ?? { url: label, success: 0, failed: 0 };
    grouped.set(label, { url: label, success: g.success + r.success, failed: g.failed + r.failed });
  }
  const all = [...grouped.values()].sort((a, b) => b.failed - a.failed || b.success - a.success);
  return { rows: all.slice(0, TOP_PAGES), others: Math.max(0, all.length - TOP_PAGES) };
}

export const visitsChart = (r: Ranked<UrlCount>): ChartSpec => ({
  kind: 'bar',
  horizontal: true,
  categories: r.rows.map((x) => x.url),
  series: [{ name: 'Visits', values: r.rows.map((x) => x.count) }],
});

export const downloadsChart = (r: Ranked<UrlOutcome>): ChartSpec => ({
  kind: 'bar',
  horizontal: true,
  stacked: true,
  categories: r.rows.map((x) => x.url),
  series: [
    { name: 'Succeeded', values: r.rows.map((x) => x.success) },
    { name: 'Failed', values: r.rows.map((x) => x.failed) },
  ],
});

/** Plot height for a ranking: room per bar plus axis and legend. */
export const rankHeight = (bars: number, legend: boolean): string =>
  `${String(Math.max(160, bars * 32 + (legend ? 72 : 48)))}px`;

export interface SuccessRate {
  total: number;
  succeeded: number;
  failed: number;
  /** 0–100, or null with no downloads. */
  percent: number | null;
}

/** Legacy Export Activity: every download_csv log; succeeded = a file over 1 KB, failed = the rest. */
export function successRate(total: number, succeeded: number): SuccessRate {
  const ok = Math.min(succeeded, total);
  return { total, succeeded: ok, failed: Math.max(0, total - ok), percent: total > 0 ? (ok / total) * 100 : null };
}

/** The searched period as text, e.g. "01/Dec/2026 00:00 – 31/Dec/2026 23:59". */
export function periodText(values: FilterValues): string {
  const show = (v: string): string => {
    const [day = '', time = ''] = v.split('T');
    const [y, m, d] = day.split('-').map(Number) as [number, number, number];
    return `${format(new Date(y, m - 1, d), 'dd/MMM/yyyy')} ${time}`;
  };
  const from = values[dateFromKey('created_at')] ?? '';
  const to = values[dateToKey('created_at')] ?? '';
  return from && to ? `${show(from)} – ${show(to)}` : '';
}
