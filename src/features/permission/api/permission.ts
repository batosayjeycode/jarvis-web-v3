// jarvis-api endpoints of the User and User Role tabs (routes/users.js, routes/user-roles.js):
//   GET /users, /users/count   `filter` (JSON), `fields`, skip/limit; the core caps `limit` at 100 for /users.
//   GET /user-roles            with `is_not_pipeline=true` (legacy: role name/description and the other
//                              columns are plain fields, not permission keys); `limit` capped at 700.
//   POST /user-roles/copy      { role_name, ref_role_id }: a new role with the reference role's permissions.
//   DELETE /user-roles/:id     legacy allows it only for a role no user has (total_user_applied 0).
//   GET /user-logs, /user-logs/count, /user-logs/statistics/{url-track,download-csv}   the User Logs tab.
// Rows are parsed with Zod; a malformed row is dropped, as legacy showed what it could.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import type { DatasetPage, DatasetSort, DatasetSource } from '@/platform/data';
import type { LogRow, UrlCount, UrlOutcome } from '../model/logs';
import type { RoleListRow, UserRow } from '../model/rows';

export const USERS_ENDPOINT = '/users';
export const ROLES_ENDPOINT = '/user-roles';
export const USERS_KEY = 'general-config.users';
export const ROLES_KEY = 'general-config.user-roles';

/** /users answers at most 100 rows a request (sociolla-core qsParserConfig). */
export const USERS_MAX_LIMIT = 100;
/** /user-roles answers at most 700; ask in chunks until one comes back short. */
export const ROLES_CHUNK = 500;
const ROLES_MAX_CHUNKS = 40;

/** Legacy `fields` for /users (no permission objects, which are large). */
export const USER_FIELDS = [
  'id',
  'user_profile_picture',
  'user_name',
  'user_email',
  'created_at',
  'role_name',
  'role_desc',
  'created_by',
  'updated_by',
  'is_active',
  'is_monitored',
].join(',');

const text = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((v) => (v === null || v === undefined ? '' : String(v)))
  .catch('');
const num = z.coerce.number().int().nullish().catch(null);
const count = z.coerce.number().nonnegative().catch(0);
const flag = z.boolean().nullish().catch(null);
const by = z
  .object({ name: text })
  .nullish()
  .transform((v) => v?.name ?? '')
  .catch('');
const objectId = z.union([z.string().min(1), z.number()]).transform(String);

const userSchema = z.object({
  _id: objectId,
  id: num,
  user_profile_picture: text,
  user_name: text,
  user_email: text,
  role_name: text,
  role_desc: text,
  created_by: by,
  updated_by: by,
  is_active: flag,
  is_monitored: flag,
  created_at: text,
});

const roleSchema = z.object({
  _id: objectId,
  id: num,
  role_name: text,
  role_desc: text,
  total_user_applied: count,
  user_applied: count,
  is_monitored: flag,
  created_at: text,
  created_by: by,
  updated_by: by,
});

export function parseUser(raw: unknown): UserRow | null {
  const p = userSchema.safeParse(raw);
  if (!p.success) return null;
  const d = p.data;
  return {
    id: d._id,
    seq: d.id ?? null,
    // Legacy stores a missing picture as the text "NULL".
    picture: d.user_profile_picture === 'NULL' ? '' : d.user_profile_picture,
    user_name: d.user_name,
    user_email: d.user_email,
    role_name: d.role_name,
    role_desc: d.role_desc,
    created_by: d.created_by,
    updated_by: d.updated_by,
    is_active: d.is_active ?? null,
    is_monitored: d.is_monitored ?? null,
    created_at: d.created_at,
  };
}

export function parseRole(raw: unknown): RoleListRow | null {
  const p = roleSchema.safeParse(raw);
  if (!p.success) return null;
  const d = p.data;
  return {
    id: d._id,
    seq: d.id ?? null,
    role_name: d.role_name,
    role_desc: d.role_desc,
    total_user_applied: d.total_user_applied,
    user_applied: d.user_applied,
    is_monitored: d.is_monitored ?? null,
    created_at: d.created_at,
    created_by: d.created_by,
    updated_by: d.updated_by,
  };
}

const rowsOf = <T>(data: unknown, parse: (raw: unknown) => T | null): T[] =>
  (Array.isArray(data) ? data : []).flatMap((raw: unknown) => {
    const row = parse(raw);
    return row ? [row] : [];
  });

/** Table column → the /users field the API sorts on. The avatar and action columns do not sort. */
export const USER_SORT_FIELDS: Readonly<Record<string, string>> = {
  seq: 'id',
  user_name: 'user_name',
  user_email: 'user_email',
  role_name: 'role_name',
  role_desc: 'role_desc',
  created_by: 'created_by.name',
  updated_by: 'updated_by.name',
  is_active: 'is_active',
  is_monitored: 'is_monitored',
  created_at: 'created_at',
};

/**
 * The `sort` parameter (sociolla-core qs-parser: comma-separated fields, `-` for descending). `_id` is always
 * last, so equal values keep one order across chunks and no row repeats or goes missing. With no column sort,
 * `_id` alone (creation order) is the default order.
 */
export function userSortParam(sort: DatasetSort | null): string {
  const field = sort ? USER_SORT_FIELDS[sort.key] : undefined;
  if (!sort || !field) return '_id';
  const dir = sort.direction === 'desc' ? '-' : '';
  return `${dir}${field},${dir}_id`;
}

/**
 * /users as a chunked dataset (ADR-015): chunk 0 also asks /users/count for the total. A column sort before
 * every user is loaded is one request: the first chunk in the API's order for that column.
 */
export function usersSource(http: HttpClient, filter: string): DatasetSource<UserRow> {
  return {
    range: async (skip, limit, signal, sort): Promise<DatasetPage<UserRow>> => {
      const list = http.get<{ data?: unknown }>(USERS_ENDPOINT, {
        params: { filter, fields: USER_FIELDS, sort: userSortParam(sort), skip, limit },
        signal,
      });
      const total =
        skip === 0
          ? http.get<{ data?: unknown }>(`${USERS_ENDPOINT}/count`, { params: { filter }, signal })
          : Promise.resolve(null);
      const [rows, counted] = await Promise.all([list, total]);
      const data = rows.data.data;
      if (!Array.isArray(data)) throw new Error('The server sent users in an unexpected format.');
      // Rows are never dropped here: a short chunk would read as "the data changed".
      const parsed = data.map((raw: unknown, i) => parseUser(raw) ?? emptyUser(raw, skip + i));
      return { rows: parsed, total: counted === null ? null : count.parse(counted.data.data) };
    },
    idOf: (row) => row.id,
    maxLimit: USERS_MAX_LIMIT,
    canSortOnServer: (sort) => Object.hasOwn(USER_SORT_FIELDS, sort.key),
    // `_id` order in memory (ObjectIds of one length compare as text in creation order).
    defaultCompare: (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  };
}

/** A row the schema rejects still takes its place (chunks must keep their length). */
function emptyUser(raw: unknown, position: number): UserRow {
  const id = (raw as { _id?: unknown } | null)?._id;
  return {
    id: typeof id === 'string' || typeof id === 'number' ? String(id) : `invalid-${String(position)}`,
    seq: null,
    picture: '',
    user_name: '',
    user_email: '',
    role_name: '',
    role_desc: '',
    created_by: '',
    updated_by: '',
    is_active: null,
    is_monitored: null,
    created_at: '',
  };
}

/** Every role matching `filter`. */
export async function fetchRoles(http: HttpClient, filter: string, signal?: AbortSignal): Promise<RoleListRow[]> {
  const rows: RoleListRow[] = [];
  for (let n = 0; n < ROLES_MAX_CHUNKS; n += 1) {
    const response = await http.get<{ data?: unknown }>(ROLES_ENDPOINT, {
      params: { filter, is_not_pipeline: true, skip: n * ROLES_CHUNK, limit: ROLES_CHUNK },
      ...(signal ? { signal } : {}),
    });
    const data = response.data.data;
    rows.push(...rowsOf(data, parseRole));
    if (!Array.isArray(data) || data.length < ROLES_CHUNK) break;
  }
  return rows;
}

/** Copies a role; resolves with the new role when the API returns it. Rejects unless `success: true`. */
export async function copyRole(http: HttpClient, refId: string, roleName: string): Promise<RoleListRow | null> {
  const response = await http.post<{ success?: unknown; data?: unknown }>(
    `${ROLES_ENDPOINT}/copy`,
    { role_name: roleName, ref_role_id: refId },
    { silent: true, skipCancellation: true },
  );
  if (response.data.success !== true) throw new Error('Copy failed');
  return parseRole(response.data.data);
}

/** Deletes a role; rejects unless `success: true`. */
export async function deleteRole(http: HttpClient, id: string): Promise<void> {
  const response = await http.delete<{ success?: unknown }>(`${ROLES_ENDPOINT}/${encodeURIComponent(id)}`, {
    silent: true,
    skipCancellation: true,
  });
  if (response.data.success !== true) throw new Error('Delete failed');
}

// ---- User Logs (routes/users.js: /user-logs, /user-logs/count, /user-logs/statistics/*) ----

export const LOGS_ENDPOINT = '/user-logs';
export const LOGS_KEY = 'general-config.user-logs';
/** /user-logs is not in the core's limit table, so jarvis-api's fallback cap of 100 applies. */
export const LOGS_MAX_LIMIT = 100;

const logSchema = z.object({
  _id: objectId,
  created_at: text,
  user_name: text,
  user_role: text,
  action: text,
  url: text,
  filesize: z.coerce.number().nullish().catch(null),
  fileurl: text,
});

export function parseLog(raw: unknown): LogRow | null {
  const p = logSchema.safeParse(raw);
  if (!p.success) return null;
  const d = p.data;
  return { ...d, id: d._id, filesize: d.filesize ?? null };
}

/** Table column → the field the API sorts on (Payload is read from the URL and does not sort). */
export const LOG_SORT_FIELDS: Readonly<Record<string, string>> = {
  created_at: 'created_at',
  user_name: 'user_name',
  user_role: 'user_role',
  action: 'action',
  url: 'url',
  filesize: 'filesize',
};

/** `sort` with `_id` as the tie-breaker; newest first by default (legacy `-created_at`). */
export function logSortParam(sort: DatasetSort | null): string {
  const field = sort ? LOG_SORT_FIELDS[sort.key] : undefined;
  if (!sort || !field) return '-created_at,-_id';
  const dir = sort.direction === 'desc' ? '-' : '';
  return `${dir}${field},${dir}_id`;
}

function newestFirst(a: LogRow, b: LogRow): number {
  const ta = Date.parse(a.created_at) || 0;
  const tb = Date.parse(b.created_at) || 0;
  return tb - ta || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}

/** /user-logs as a chunked dataset: chunk 0 also asks the count; a column sort is one request. */
export function logsSource(http: HttpClient, filter: string): DatasetSource<LogRow> {
  return {
    range: async (skip, limit, signal, sort): Promise<DatasetPage<LogRow>> => {
      const list = http.get<{ data?: unknown }>(LOGS_ENDPOINT, {
        params: { filter, sort: logSortParam(sort), skip, limit },
        signal,
      });
      const total =
        skip === 0
          ? http.get<{ data?: unknown }>(`${LOGS_ENDPOINT}/count`, { params: { filter }, signal })
          : Promise.resolve(null);
      const [rows, counted] = await Promise.all([list, total]);
      const data = rows.data.data;
      if (!Array.isArray(data)) throw new Error('The server sent user logs in an unexpected format.');
      const parsed = data.map(
        (raw: unknown, i): LogRow =>
          parseLog(raw) ?? {
            id: `invalid-${String(skip + i)}`,
            created_at: '',
            user_name: '',
            user_role: '',
            action: '',
            url: '',
            filesize: null,
            fileurl: '',
          },
      );
      return { rows: parsed, total: counted === null ? null : count.parse(counted.data.data) };
    },
    idOf: (row) => row.id,
    maxLimit: LOGS_MAX_LIMIT,
    canSortOnServer: (sort) => Object.hasOwn(LOG_SORT_FIELDS, sort.key),
    defaultCompare: newestFirst,
  };
}

const urlCount = z.object({ _id: text, count: count });
const urlOutcome = z.object({ _id: text, success: count, failed: count });

export interface LogSummary {
  visits: UrlCount[];
  downloads: UrlOutcome[];
  /** Every download_csv log in the period. */
  downloadTotal: number;
  /** download_csv logs with a file over 1 KB. */
  downloadSucceeded: number;
}

/**
 * The summaries under the table, for the searched period (the statistics endpoints take only a period):
 * url_track and download_csv by URL, and legacy's two download counts for the success rate.
 */
export async function fetchLogSummary(
  http: HttpClient,
  period: { $gte: string; $lte: string },
  signal?: AbortSignal,
): Promise<LogSummary> {
  const opts = signal ? { signal } : {};
  const dates = { start_date: period.$gte, end_date: period.$lte };
  const countOf = (extra: Record<string, unknown>) =>
    http.get<{ data?: unknown }>(`${LOGS_ENDPOINT}/count`, {
      params: { filter: JSON.stringify({ created_at: period, action: 'download_csv', ...extra }) },
      ...opts,
    });
  const [visits, downloads, total, succeeded] = await Promise.all([
    http.get<{ data?: unknown }>(`${LOGS_ENDPOINT}/statistics/url-track`, { params: dates, ...opts }),
    http.get<{ data?: unknown }>(`${LOGS_ENDPOINT}/statistics/download-csv`, { params: dates, ...opts }),
    countOf({}),
    countOf({ filesize: { $gt: 1 } }),
  ]);
  const list = <T>(data: unknown, schema: z.ZodType<T>): T[] =>
    (Array.isArray(data) ? data : []).flatMap((raw: unknown) => {
      const p = schema.safeParse(raw);
      return p.success ? [p.data] : [];
    });
  return {
    visits: list(visits.data.data, urlCount).map((v) => ({ url: v._id, count: v.count })),
    downloads: list(downloads.data.data, urlOutcome).map((d) => ({
      url: d._id,
      success: d.success,
      failed: d.failed,
    })),
    downloadTotal: count.parse(total.data.data),
    downloadSucceeded: count.parse(succeeded.data.data),
  };
}
