// GET /user-roles with the menu's keys (`permission[]`: the API answers only those keys' objects, each with
// all its actions), and PUT /user-roles/bulk to save. Parsed with Zod; a malformed row is dropped.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import type { BulkRole, RoleRow } from '../model/roles';

export const ROLE_KEY = 'general-config.user-roles';
export const ENDPOINT = '/user-roles';

const stored = z.record(z.string(), z.unknown()).catch({});
const roleSchema = z.object({
  _id: z.union([z.string(), z.number()]).transform(String),
  role_name: z.string(),
  role_desc: z
    .string()
    .nullish()
    .transform((v) => v ?? ''),
  permission: z.record(z.string(), stored).catch({}),
});

/** /user-roles answers at most 700 rows a request (jarvis-api limit): ask in chunks until one comes back short. */
export const CHUNK = 500;
const MAX_CHUNKS = 40;

const parseRows = (data: unknown): RoleRow[] =>
  (Array.isArray(data) ? data : []).flatMap((item: unknown) => {
    const parsed = roleSchema.safeParse(item);
    return parsed.success
      ? [
          {
            id: parsed.data._id,
            role_name: parsed.data.role_name,
            role_desc: parsed.data.role_desc,
            permission: parsed.data.permission,
          },
        ]
      : [];
  });

/** Every role matching `params` (legacy loaded one page at a time; ADR-015 loads the whole result). */
export async function fetchAllRoles(
  http: HttpClient,
  params: Readonly<Record<string, unknown>>,
  signal?: AbortSignal,
): Promise<RoleRow[]> {
  const rows: RoleRow[] = [];
  for (let n = 0; n < MAX_CHUNKS; n += 1) {
    const response = await http.get<{ data?: unknown }>(ENDPOINT, {
      params: { ...params, skip: n * CHUNK, limit: CHUNK },
      ...(signal ? { signal } : {}),
    });
    const data = response.data.data;
    const chunk = parseRows(data);
    rows.push(...chunk);
    if (!Array.isArray(data) || data.length < CHUNK) break;
  }
  return rows;
}

/** Saves; rejects unless the API answers `success: true`. */
export async function saveRoles(http: HttpClient, body: { data: BulkRole[] }): Promise<void> {
  const response = await http.put<{ success?: unknown }>(`${ENDPOINT}/bulk`, body, {
    silent: true,
    skipCancellation: true,
  });
  if (response.data.success !== true) throw new Error('Save failed');
}
