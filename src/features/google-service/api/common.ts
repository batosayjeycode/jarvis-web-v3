// Shared plumbing for the Google Service endpoints (jarvis-api routes digital-marketings.js, analytics.js,
// saved-query-google.js). Every answer is parsed with Zod; unknown fields are ignored.

import { z } from 'zod';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';

export class UnexpectedResponseError extends Error {
  constructor(detail: string) {
    super(`The server sent an unexpected answer (${detail}). Please try again.`);
    this.name = 'UnexpectedResponseError';
  }
}

/** A GA4 cell: GA sends every value as a string; null or missing stays empty. */
export const cell = z.union([z.string(), z.number(), z.boolean(), z.null()]).catch(null);
export const gaRow = z.record(z.string(), cell);
export type GaRow = z.infer<typeof gaRow>;

/** `{ data: [...], recordsTotal }`, the shape of the paged GA4 reports. */
export const pagedRows = z.object({
  data: z.array(gaRow).catch([]),
  recordsTotal: z.union([z.number(), z.string()]).transform(Number).catch(0),
});

/** GET `url` and parse `response.data.data` with `schema`. */
export async function getData<S extends z.ZodType>(
  http: HttpClient,
  url: string,
  params: Record<string, unknown>,
  schema: S,
  signal?: AbortSignal,
  options: { silent?: boolean; skipCancellation?: boolean } = {},
): Promise<z.output<S>> {
  const response = await http.get<{ data?: unknown }>(url, { params, ...options, ...(signal ? { signal } : {}) });
  const data = response.data.data;
  rejectQueryPreview(data);
  const parsed = schema.safeParse(data ?? null);
  if (!parsed.success) throw new UnexpectedResponseError(parsed.error.issues[0]?.message ?? 'invalid response');
  return parsed.data;
}
