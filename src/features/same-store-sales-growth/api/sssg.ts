// GET /v2/sinclair/sssg-rules (jarvis-api routes/v2/sinclair/sssg-rules.js → queries/v2/sinclair/sssg-rules.js).
//
// What the endpoint accepts (checked in the backend source):
//   start_year, end_year  required; rows have effective_year in the range.
//   limit, skip           required. Joi allows limit ≤ 10000, but sociolla-core's qs-parser caps this route at
//                         jarvis-api's fallback of 100 (it is not registered in qsParserConfig): a larger
//                         limit answers 400 "query parameter 'limit' is out of range". So every request
//                         sends REQUEST_LIMIT (10) for that check…
//   is_no_limit=true      …and asks for the load-all window instead (SqlUtils.buildPaginationClause:
//                         SqlUtils.MAX_LOAD_ROWS = 10,000 rows from `skip`, never unbounded). Needs the
//                         jarvis-api change in docs/backend-patches/jarvis-api-sssg-is-no-limit.patch; an
//                         unpatched API returns only 10 rows, which the loader reports as an error.
//   order_by, order_by_type  default `s.store ASC, s.is_active ASC`, which can tie (two stores with one
//                         name), so ranges ask for `store_id ASC`: one row per store, a unique order.
//   recordsTotal          `count(*) over()` of the grouped rows; pg sends it as a string.
// Column filters are not sent: they filter the loaded rows (model/refine.ts). The endpoint applies its
// `country` filter after LIMIT/OFFSET, so sending it would break paging and the total anyway.

import { z } from 'zod';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';
import type { DatasetPage, DatasetSource } from '@/platform/data';
import type { SssgParams } from '../model/filters';
import type { SssgRow } from '../model/rows';

export const ENDPOINT = '/v2/sinclair/sssg-rules';
/** Sent as `limit` on every request: passes the core library's check (≤ 100 for this route). */
export const REQUEST_LIMIT = 10;
/** Rows per request with `is_no_limit=true` (jarvis-api SqlUtils.MAX_LOAD_ROWS). */
export const LOAD_WINDOW = 10_000;
/** The stable server order used for every request (store_id is unique per row). */
export const STABLE_ORDER = { order_by: 'store_id', order_by_type: 'ASC' } as const;

const text = z.union([z.string(), z.number()]).transform(String);
const rowSchema = z
  .object({
    store_id: text,
    store_name: text.nullish(),
    opening_date: z.string().nullish(),
    country: text.nullish(),
    is_active: text.nullish(),
  })
  .catchall(z.unknown());

const responseSchema = z.object({
  data: z.array(z.unknown()),
  recordsTotal: z.coerce.number().int().nonnegative(),
});

export class UnexpectedResponseError extends Error {
  constructor(detail: string) {
    super(`The server sent SSSG rules in an unexpected format (${detail}). Nothing is shown rather than partial data.`);
    this.name = 'UnexpectedResponseError';
  }
}

export function parseRow(raw: unknown, years: readonly number[]): SssgRow {
  const parsed = rowSchema.safeParse(raw);
  if (!parsed.success) throw new UnexpectedResponseError(parsed.error.issues[0]?.message ?? 'invalid row');
  const r = parsed.data;
  const comp: Record<number, boolean> = {};
  for (const y of years) comp[y] = r[`comp_${String(y)}`] === true;
  return {
    id: r.store_id,
    store_id: r.store_id,
    store_name: r.store_name ?? '',
    opening_date: r.opening_date ?? null,
    country: r.country ?? '',
    is_active: r.is_active ?? '',
    comp,
  };
}

/** The `LOAD_WINDOW` rows from `skip` (the API ignores `limit` with `is_no_limit`). */
export async function fetchSssgPage(
  http: HttpClient,
  params: SssgParams,
  years: readonly number[],
  skip: number,
  signal: AbortSignal,
): Promise<DatasetPage<SssgRow>> {
  const response = await http.get<{ data?: unknown }>(ENDPOINT, {
    params: { ...params, ...STABLE_ORDER, skip, limit: REQUEST_LIMIT, is_no_limit: true },
    signal,
  });
  const data = response.data.data;
  rejectQueryPreview(data);
  const parsed = responseSchema.safeParse(data);
  if (!parsed.success) throw new UnexpectedResponseError(parsed.error.issues[0]?.message ?? 'invalid response');
  // Past the last row the API reports 0 (its total comes from the first row); keep that as is.
  return { rows: parsed.data.data.map((row) => parseRow(row, years)), total: parsed.data.recordsTotal };
}

/**
 * The endpoint as a dataset source (ADR-015) in windows of LOAD_WINDOW rows, always in `store_id` order. No
 * column sorts on the server (other orders can tie, and the comp columns are computed); the page loads every
 * window on Search, so sorts and filters run in memory.
 */
export function sssgSource(http: HttpClient, params: SssgParams, years: readonly number[]): DatasetSource<SssgRow> {
  return {
    range: (skip, _limit, signal) => fetchSssgPage(http, params, years, skip, signal),
    idOf: (row) => row.id,
    window: LOAD_WINDOW,
  };
}
