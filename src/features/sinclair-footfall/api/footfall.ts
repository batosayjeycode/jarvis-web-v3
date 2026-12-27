// GET /v2/sinclair/footfall (legacy sinclair/footfall.vue `doFindReportType('footfall')`). One response holds
// every row of the range, already grouped by period: no paging. Parsed with Zod; unknown fields are ignored.

import { z } from 'zod';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';
import type { FootfallParams } from '../model/filters';
import type { FootfallResponse } from '../model/report';

export const ROLE_KEY = 'sinclair.footfall';
export const ENDPOINT = '/v2/sinclair/footfall';

// Counts arrive as strings (Postgres SUM) or numbers.
const row = z.record(z.string(), z.union([z.string(), z.number(), z.null()]));
const totals = z.record(z.string(), z.union([z.string(), z.number(), z.null()])).catch({});
const footer = z.object({ grand_total: totals }).catch({ grand_total: {} });

const toNumbers = (t: Record<string, string | number | null>): Record<string, number> =>
  Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Number(v) || 0]));

export const footfallSchema = z
  .object({
    data: z.array(row).catch([]),
    data_compare: z.array(row).catch([]),
    data_footer: footer,
    data_footer_compare: footer,
  })
  .transform((d): FootfallResponse => ({
    data: d.data,
    data_compare: d.data_compare,
    grand_total: toNumbers(d.data_footer.grand_total),
    grand_total_compare: toNumbers(d.data_footer_compare.grand_total),
  }));

export async function fetchFootfall(
  http: HttpClient,
  params: FootfallParams,
  signal?: AbortSignal,
): Promise<FootfallResponse> {
  const response = await http.get<{ data?: unknown }>(ENDPOINT, { params, ...(signal ? { signal } : {}) });
  const data = response.data.data;
  rejectQueryPreview(data);
  return footfallSchema.parse(data ?? {});
}
