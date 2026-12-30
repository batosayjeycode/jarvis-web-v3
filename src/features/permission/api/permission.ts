// jarvis-api endpoints of the User and User Role tabs (routes/users.js, routes/user-roles.js):
//   GET /users, /users/count   `filter` (JSON), `fields`, skip/limit; the core caps `limit` at 100 for /users.
//   GET /user-roles            with `is_not_pipeline=true` (legacy: role name/description and the other
//                              columns are plain fields, not permission keys); `limit` capped at 700.
//   POST /user-roles/copy      { role_name, ref_role_id }: a new role with the reference role's permissions.
//   DELETE /user-roles/:id     legacy allows it only for a role no user has (total_user_applied 0).
// Rows are parsed with Zod; a malformed row is dropped, as legacy showed what it could.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import type { DatasetPage, DatasetSort, DatasetSource } from '@/platform/data';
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
