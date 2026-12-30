// User Logs tab (legacy permission.vue `section=user-logs`, tableStructureUserLogs): filters, rows and cells.
//
// Legacy rules kept:
//   - Timestamp From and To are required; the form starts at the first day of this month 00:00 → today 23:59
//     (legacy used the same period when the URL had none).
//   - "CSV Download Size" needs Action to be a download (legacy: Action must contain "download"). `<N` and `>N`
//     mean smaller / larger than N KB; a plain number is exact.
// Changed: Action is a choice of the five values the API stores, matched exactly (legacy: a text box matched
// any part, or exactly with `action=<value>`); a legacy link's Action is mapped onto the choice.

import { TZDate } from '@date-fns/tz';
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
  { key: 'created_at', label: 'Timestamp', sortable: true },
  { key: 'user_name', label: 'User Name', sortable: true },
  { key: 'user_role', label: 'User Role', sortable: true },
  { key: 'action', label: 'Action', sortable: true },
  { key: 'url', label: 'URL Accessed', sortable: true, expands: true },
  { key: 'filesize', label: 'CSV Size (KB)', sortable: true, align: 'end' },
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

/**
 * The page a log points at, as the table shows it: the path only (`/soco-dashboard`). The host is the same on
 * every log and the query is the payload; both are in the row's details with the full URL.
 */
export function pagePath(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname === '/' ? u.host : decodeURIComponent(u.pathname);
  } catch {
    return url.split('?')[0] ?? url;
  }
}

const fmt = (n: number): string => n.toLocaleString('en-US');

export function logCellText(row: LogRow, key: string, timeZone: string): string {
  switch (key) {
    case 'created_at':
      return formatCountryDate(row.created_at, timeZone);
    case 'filesize':
      return row.filesize === null ? '' : fmt(row.filesize);
    case 'user_name':
    case 'user_role':
    case 'action':
    case 'url':
      return row[key];
    default:
      return '';
  }
}
