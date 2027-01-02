// Contribution Dashboard endpoints (legacy contribution-dashboard.vue, store/resources/v2
// getV2Brand, util/check-fresh-access.js). Responses are parsed with Zod; unknown fields are ignored.

import { z } from 'zod';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';
import type { ContributionParams } from '../model/filters';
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
