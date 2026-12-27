// GET /v2/wishlist (jarvis-api routes/v2/wishlist.js → controllers/v2/wishlist.js → queries/v2/wishlist.js).
//
// What the endpoint accepts (checked in the backend source):
//   start_date, end_date   validated by FilterInput (Joi dates, end ≥ start, both required).
//   keyword                not validated; matched with SIMILAR TO against brand, reference, name and variant.
//   skip, limit, is_no_limit  sociolla-core's qs-parser caps `limit` per route; this route is not registered in
//                          its qsParserConfig, so jarvis-api's fallback of 100 applies (above it: 400 "query
//                          parameter 'limit' is out of range"). So `limit` stays at REQUEST_LIMIT (10) and
//                          `is_no_limit=true` asks for the load-all window: SqlUtils.buildPaginationClause returns
//                          MAX_LOAD_ROWS (10,000) rows from `skip`, never unbounded (jarvis-api change
//                          docs/backend-patches/jarvis-api-wishlist-load-all.patch). Every window loads on Search.
//   order_by, order_by_type  whitelisted columns + ASC/DESC, then the whole GROUP BY key (jarvis-api 1f18be442),
//                          so the order is unique. Not sent: every record is loaded, so sorting is local; windows
//                          use the default order (`reference`, then the tie-break).
//   recordsTotal           `COUNT(*) OVER ()` from the first row; 0 when nothing matches.

import { z } from 'zod';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';
import type { DatasetPage, DatasetSource } from '@/platform/data';
import type { WishlistParams } from '../model/filters';
import { COLUMN_KEYS, type CellValue, type ColumnKey, type WishlistRow } from '../model/rows';

export const ENDPOINT = '/v2/wishlist';
/** Passes the core limit check (≤ 100); the rows come from the window. */
export const REQUEST_LIMIT = 10;
/** Rows per request with `is_no_limit=true` (jarvis-api SqlUtils.MAX_LOAD_ROWS). */
export const LOAD_WINDOW = 10_000;
export const ROLE_KEY = 'b2c-sociolla.product-wishlist';

const cell = z.union([z.string(), z.number(), z.null()]).catch(null);
const rowSchema = z.object({ total_wishlist: z.union([z.string(), z.number()]) }).catchall(z.unknown());
const responseSchema = z.object({
  data: z.array(z.unknown()),
  recordsTotal: z.coerce.number().int().nonnegative(),
});

export class UnexpectedResponseError extends Error {
  constructor(detail: string) {
    super(`The server sent wishlists in an unexpected format (${detail}). Nothing is shown rather than partial data.`);
    this.name = 'UnexpectedResponseError';
  }
}

export function parseRow(raw: unknown): WishlistRow {
  const parsed = rowSchema.safeParse(raw);
  if (!parsed.success) throw new UnexpectedResponseError(parsed.error.issues[0]?.message ?? 'invalid row');
  const values = Object.fromEntries(COLUMN_KEYS.map((key) => [key, cell.parse(parsed.data[key] ?? null)])) as Record<
    ColumnKey,
    CellValue
  >;
  const id = JSON.stringify([values.reference, values.product_name, values.product_attribute, values.brand]);
  return { id, values };
}

export async function fetchWishlistPage(
  http: HttpClient,
  params: WishlistParams,
  skip: number,
  signal: AbortSignal,
): Promise<DatasetPage<WishlistRow>> {
  const response = await http.get<{ data?: unknown }>(ENDPOINT, {
    params: { ...params, skip, limit: REQUEST_LIMIT, is_no_limit: true },
    signal,
  });
  const data = response.data.data;
  rejectQueryPreview(data);
  const parsed = responseSchema.safeParse(data);
  if (!parsed.success) throw new UnexpectedResponseError(parsed.error.issues[0]?.message ?? 'invalid response');
  return { rows: parsed.data.data.map(parseRow), total: parsed.data.recordsTotal };
}

/**
 * The endpoint as a windowed dataset source (ADR-015, load-all windows): each range is a 10,000-row window in
 * the API's default (unique) order. Search loads them all; sorting is then local.
 */
export function wishlistSource(http: HttpClient, params: WishlistParams): DatasetSource<WishlistRow> {
  return {
    range: (skip, _limit, signal) => fetchWishlistPage(http, params, skip, signal),
    idOf: (row) => row.id,
    window: LOAD_WINDOW,
  };
}
