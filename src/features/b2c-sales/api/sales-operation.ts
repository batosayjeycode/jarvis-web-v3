// Sales Operation Dashboard endpoints (jarvis-api routes/v2/sales-operation-dashboard.js and the option
// lists legacy loads for this tab). Responses are parsed with Zod; unknown fields are ignored.

import { z } from 'zod';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';
import type { CurrencyMeta } from '@/platform/format/number';
import type { SodParams } from '../model/filters';

export const ROLE_KEY = 'b2c-sociolla.sales-operation-dashboard';
export const DATA_VISIBILITY_KEY = 'b2c-sociolla.data-visibility';

const record = z.record(z.string(), z.unknown());
const currencyMeta = z
  .object({
    decimal_places: z.number().optional(),
    thousand_separator: z.string().optional(),
    decimal_separator: z.string().optional(),
    rounding: z.number().optional(),
    columns: z.array(z.string()).optional(),
    footer_columns: z.array(z.string()).optional(),
  })
  .nullish()
  .catch(null);

const summarySchema = z.object({
  data: z.array(record).catch([]),
  data_footer: z.object({ grand_total: record.nullish() }).nullish().catch(null),
  currency_meta: currencyMeta,
});

export interface SummaryResponse {
  rows: Record<string, unknown>[];
  grandTotal: Record<string, unknown> | null;
  meta: CurrencyMeta | null;
}

/**
 * GET /v2/sales-operation-dashboard/platform (`report_type=top_platform_store`): every row (`is_no_limit`;
 * jarvis-api still requires `limit`) and the grand total. Feeds the Sales Summary.
 */
export async function fetchSummary(
  http: HttpClient,
  params: SodParams,
  signal?: AbortSignal,
): Promise<SummaryResponse> {
  const response = await http.get<{ data?: unknown }>('/v2/sales-operation-dashboard/platform', {
    params: { ...params, report_type: 'top_platform_store', is_no_limit: true, skip: 0, limit: 10 },
    ...(signal ? { signal } : {}),
  });
  const data = response.data.data;
  rejectQueryPreview(data);
  const parsed = summarySchema.parse(data ?? {});
  return {
    rows: parsed.data,
    grandTotal: parsed.data_footer?.grand_total ?? null,
    meta: (parsed.currency_meta ?? null) as CurrencyMeta | null,
  };
}

// ---- option lists (one fetch per country, shared through TanStack Query) -------------------------------

const listOf = <T>(schema: z.ZodType<T>, value: unknown): T[] =>
  (Array.isArray(value) ? (value as unknown[]) : []).flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });

export interface PlatformOption {
  order_platform: string;
  business_unit: string | null;
}

/** GET /v2/platforms: `order_platform` values (legacy `getV2PlatformsNew`). */
export async function fetchPlatforms(http: HttpClient, signal?: AbortSignal): Promise<PlatformOption[]> {
  const response = await http.get<{ data?: unknown }>('/v2/platforms', {
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  return listOf(z.object({ order_platform: z.string(), business_unit: z.string().nullish() }), response.data.data).map(
    (p) => ({ order_platform: p.order_platform, business_unit: p.business_unit ?? null }),
  );
}

/** GET /v2/b2c/order-types (legacy `getV2OrderTypes`). */
export async function fetchOrderTypes(http: HttpClient, signal?: AbortSignal): Promise<string[]> {
  const response = await http.get<{ data?: unknown }>('/v2/b2c/order-types', {
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  return listOf(z.object({ order_type: z.string() }), response.data.data).map((o) => o.order_type);
}

/** GET /v2/group-platform: group names (legacy `getV2GroupPlatform`). */
export async function fetchGroupPlatforms(http: HttpClient, signal?: AbortSignal): Promise<string[]> {
  const response = await http.get<{ data?: unknown }>('/v2/group-platform', {
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  return [...new Set(listOf(z.object({ group_name: z.string() }), response.data.data).map((g) => g.group_name))];
}

export interface FilterOptionGroup {
  /** e.g. "Brand". */
  category: string;
  options: { id: string; label: string }[];
}

const searchNode = z.object({
  id: z.string(),
  label: z.string(),
  searchCategory: z.string().nullish(),
  children: z.array(z.object({ id: z.string(), label: z.string() })).nullish(),
});

/** GET /v2/search?search_type=sod: brands, product variants, categories and owners matching a keyword. */
export async function searchFilterOptions(
  http: HttpClient,
  keyword: string,
  signal?: AbortSignal,
): Promise<FilterOptionGroup[]> {
  const response = await http.get<{ data?: unknown }>('/v2/search', {
    params: { keyword, search_type: 'sod' },
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  return listOf(searchNode, response.data.data).flatMap((group) =>
    group.children?.length
      ? [
          {
            category: group.searchCategory ?? group.id,
            options: group.children.map(({ id, label }) => ({ id, label })),
          },
        ]
      : [],
  );
}
