// Contribution Dashboard endpoints (legacy contribution-dashboard.vue, store/resources/v2
// getV2Brand, util/check-fresh-access.js). Responses are parsed with Zod; unknown fields are ignored.

import { z } from 'zod';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';
import type { ContributionParams, BrandRef } from '../model/filters';
import type { ContributionResponse } from '../model/table';
import type { ContributionTab } from '../model/tabs';

const cellValue = z.union([z.string(), z.number(), z.null()]);
const row = z.record(z.string(), cellValue);

/** `data` of GET /v2/sinclair/contribution-dashboard/{category|brand}. */
export const contributionSchema = z.object({
  data: z.array(row).catch([]),
  grandtotal: z.array(row).catch([]),
});

export async function fetchContribution(
  http: HttpClient,
  tab: ContributionTab,
  params: ContributionParams,
  signal?: AbortSignal,
): Promise<ContributionResponse> {
  const response = await http.get<{ data?: unknown }>(tab.endpoint, { params, ...(signal ? { signal } : {}) });
  const data = response.data.data;
  rejectQueryPreview(data);
  return contributionSchema.parse(data ?? {});
}

const brandSchema = z.object({ id: z.union([z.number(), z.string()]), brand: z.string() });

/** GET /v2/brands/list-name?length=5000&is_show_all=true (legacy getV2Brand with `is_show_all`). */
export async function fetchBrands(http: HttpClient, signal?: AbortSignal): Promise<BrandRef[]> {
  const response = await http.get<{ data?: unknown }>('/v2/brands/list-name', {
    params: { length: 5000, is_show_all: true },
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  const list = Array.isArray(response.data.data) ? (response.data.data as unknown[]) : [];
  return list.flatMap((item) => {
    const parsed = brandSchema.safeParse(item);
    return parsed.success ? [{ id: parsed.data.id, brand: parsed.data.brand }] : [];
  });
}
