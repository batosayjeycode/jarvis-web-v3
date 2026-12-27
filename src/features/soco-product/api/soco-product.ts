// GET /v2/soco-product-tags (jarvis-api routes/v2/soco-product-tags.js → queries/v2/soco-product-tags.js).
//
// What the endpoint accepts (checked in the backend source):
//   keywords[], active_in[], filter_by, keyword_filter[]   validated by FilterInput; filter_by must be a
//                         known column, or the API answers 400.
//   skip, limit           limit is clamped to 1…10000 without an error (LIMIT_ALL_DATA), so asking for
//                         more silently returns 10,000 → ENDPOINT_MAX_LIMIT, sent as maxLimit: the
//                         largest chunk, never the largest result (the rest comes in further chunks).
//   order_by, order_by_type  any output column (whitelisted), always followed by `id, id_product_attribute`,
//                         so a sorted chunk never repeats or skips rows → every column sorts on the server.
//                         Without order_by: `id ASC, id_product_attribute ASC` (defaultCompare).
//   recordsTotal          `COUNT(*) OVER()` after every filter; the body is streamed JSON.

import { z } from 'zod';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';
import type { DatasetPage, DatasetSort, DatasetSource } from '@/platform/data';
import { COLUMN_KEYS, type ColumnKey } from '../model/columns';
import type { SocoParams } from '../model/filters';
import type { CellValue, SocoRow } from '../model/rows';

export const ENDPOINT = '/v2/soco-product-tags';
export const ENDPOINT_MAX_LIMIT = 10_000;
export const ROLE_KEY = 'soco.product-hierarchy';

const cell = z.union([z.string(), z.number(), z.boolean(), z.null()]).catch(null);
const rowSchema = z
  .object({ id_product_attribute: z.union([z.string(), z.number()]).transform(String) })
  .catchall(z.unknown());
const responseSchema = z.object({
  data: z.array(z.unknown()),
  recordsTotal: z.coerce.number().int().nonnegative(),
});

export class UnexpectedResponseError extends Error {
  constructor(detail: string) {
    super(`The server sent products in an unexpected format (${detail}). Nothing is shown rather than partial data.`);
    this.name = 'UnexpectedResponseError';
  }
}

export function parseRow(raw: unknown): SocoRow {
  const parsed = rowSchema.safeParse(raw);
  if (!parsed.success) throw new UnexpectedResponseError(parsed.error.issues[0]?.message ?? 'invalid row');
  const values: Partial<Record<ColumnKey, CellValue>> = {};
  for (const key of COLUMN_KEYS) {
    if (key in parsed.data) values[key] = cell.parse(parsed.data[key]);
  }
  return { id: parsed.data.id_product_attribute, values };
}

export async function fetchSocoPage(
  http: HttpClient,
  params: SocoParams,
  skip: number,
  limit: number,
  signal: AbortSignal,
  sort: DatasetSort | null = null,
): Promise<DatasetPage<SocoRow>> {
  const order = sort ? { order_by: sort.key, order_by_type: sort.direction === 'desc' ? 'DESC' : 'ASC' } : {};
  const response = await http.get<{ data?: unknown }>(ENDPOINT, {
    params: { ...params, ...order, skip, limit },
    signal,
  });
  const data = response.data.data;
  rejectQueryPreview(data);
  const parsed = responseSchema.safeParse(data);
  if (!parsed.success) throw new UnexpectedResponseError(parsed.error.issues[0]?.message ?? 'invalid response');
  return { rows: parsed.data.data.map(parseRow), total: parsed.data.recordsTotal };
}

const numeric = (v: unknown): number => (typeof v === 'number' ? v : Number(v));

/** The endpoint's default order (`id ASC, id_product_attribute ASC`), for restoring it in memory. */
export function defaultOrder(a: SocoRow, b: SocoRow): number {
  return numeric(a.values.id) - numeric(b.values.id) || numeric(a.id) - numeric(b.id);
}

const SORTABLE: readonly string[] = COLUMN_KEYS;

/** The endpoint as a chunked dataset source (ADR-015): ranges in the default or a server-sorted order. */
export function socoSource(http: HttpClient, params: SocoParams): DatasetSource<SocoRow> {
  return {
    range: (skip, limit, signal, sort) => fetchSocoPage(http, params, skip, limit, signal, sort),
    idOf: (row) => row.id,
    maxLimit: ENDPOINT_MAX_LIMIT,
    canSortOnServer: (sort) => SORTABLE.includes(sort.key),
    defaultCompare: defaultOrder,
  };
}
