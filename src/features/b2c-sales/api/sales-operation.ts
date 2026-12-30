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

// ---- period charts and Order Value Distribution ----------------------------------------------------------

export const PERIOD_METRICS = ['order', 'nmv', 'aut', 'aov', 'aur'] as const;
export type PeriodMetric = (typeof PERIOD_METRICS)[number];

const periodSchema = z.object({
  mp: z.array(record).catch([]),
  platform: z.array(record).catch([]),
  store: z.array(record).catch([]),
  currency_meta: currencyMeta,
});

/** Pivoted rows per split: keys `<metric>_mp_<period>`, `<metric>_cp_<period>`, `<metric>_growth_<MP period>`. */
export interface PeriodResponse {
  mp: Record<string, unknown>[];
  platform: Record<string, unknown>[];
  store: Record<string, unknown>[];
  meta: CurrencyMeta | null;
}

/** GET /v2/sales-operation-dashboard/period: one request feeds the five period charts (legacy `report_type=period`). */
export async function fetchPeriod(http: HttpClient, params: SodParams, signal?: AbortSignal): Promise<PeriodResponse> {
  const response = await http.get<{ data?: unknown }>('/v2/sales-operation-dashboard/period', {
    params: { ...params, report_type: 'period', report_types: [...PERIOD_METRICS], skip: 0, limit: 10 },
    ...(signal ? { signal } : {}),
  });
  const data = response.data.data;
  rejectQueryPreview(data);
  const parsed = periodSchema.parse(data ?? {});
  return {
    mp: parsed.mp,
    platform: parsed.platform,
    store: parsed.store,
    meta: (parsed.currency_meta ?? null) as CurrencyMeta | null,
  };
}

const ovdRow = z.object({
  order_date: z.string().nullish(),
  order_source: z.string().nullish(),
  store_alias: z.string().nullish(),
  range: z.string().nullish(),
  order_count: z.union([z.string(), z.number()]).nullish(),
});
export interface OvdRow {
  /** The period, platform or store the row counts. */
  entity: string;
  range: string;
  orders: number;
}
export interface OvdResponse {
  mp: OvdRow[];
  platform: OvdRow[];
  store: OvdRow[];
}

const ovdRows = (value: unknown, entity: (r: z.infer<typeof ovdRow>) => string | null | undefined): OvdRow[] =>
  listOf(ovdRow, value).map((r) => ({
    entity: entity(r) ?? '-',
    range: r.range ?? 'Other range',
    orders: Number(r.order_count ?? 0) || 0,
  }));

/** GET /v2/order-value-distributions (`report_type=aov_distribution`): orders per value range. */
export async function fetchOvd(http: HttpClient, params: SodParams, signal?: AbortSignal): Promise<OvdResponse> {
  const response = await http.get<{ data?: unknown }>('/v2/order-value-distributions', {
    params: { ...params, report_type: 'aov_distribution' },
    ...(signal ? { signal } : {}),
  });
  const data = response.data.data;
  rejectQueryPreview(data);
  const d = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
  return {
    mp: ovdRows(d['mp'], (r) => r.order_date),
    platform: ovdRows(d['platform'], (r) => r.order_source),
    store: ovdRows(d['store'], (r) => r.store_alias),
  };
}

// ---- Order Value Distribution matrix (routes/v2/order-value-distribution-config.js) ---------------------

export const OVD_MATRIX_KEY = 'b2c-sociolla.sales-operation-dashboard-ovd-matrix';
const OVD_CONFIG = '/v2/order-value-distribution-config';
const OVD_CHUNK = 100;
const OVD_MAX_CHUNKS = 10;

export interface OvdRange {
  id: string;
  label: string;
  from: number;
  to: number;
}
export interface OvdRangeInput {
  label: string;
  from: number;
  to: number;
}

const rangeSchema = z.object({
  id: z.union([z.number(), z.string()]),
  range_type: z.string().nullish(),
  from_value: z.union([z.number(), z.string()]).nullish(),
  to_value: z.union([z.number(), z.string()]).nullish(),
});

/** Every range of the active country (the list is small; loaded in chunks of 100), lowest From Value first. */
export async function fetchOvdRanges(http: HttpClient, signal?: AbortSignal): Promise<OvdRange[]> {
  const out: OvdRange[] = [];
  for (let n = 0; n < OVD_MAX_CHUNKS; n += 1) {
    const response = await http.get<{ data?: unknown }>(OVD_CONFIG, {
      params: { skip: n * OVD_CHUNK, limit: OVD_CHUNK, order_by: 'from_value', order_by_type: 'asc' },
      ...(signal ? { signal } : {}),
    });
    const body = response.data.data as { data?: unknown } | unknown[] | undefined;
    const list = Array.isArray(body) ? body : (body as { data?: unknown } | undefined)?.data;
    const rows = listOf(rangeSchema, list);
    out.push(
      ...rows.map((r) => ({
        id: String(r.id),
        label: r.range_type ?? '',
        from: Number(r.from_value ?? 0) || 0,
        to: Number(r.to_value ?? 0) || 0,
      })),
    );
    if (!Array.isArray(list) || list.length < OVD_CHUNK) break;
  }
  return out.sort((a, b) => a.from - b.from || a.to - b.to);
}

const body = (r: OvdRangeInput) => ({ range_type: r.label, from_value: r.from, to_value: r.to });
const ok = (data: { success?: unknown }, what: string): void => {
  if (data.success !== true) throw new Error(`${what} failed`);
};

export async function createOvdRange(http: HttpClient, range: OvdRangeInput): Promise<void> {
  const response = await http.post<{ success?: unknown }>(OVD_CONFIG, body(range), {
    silent: true,
    skipCancellation: true,
  });
  ok(response.data, 'Save');
}

export async function updateOvdRange(http: HttpClient, id: string, range: OvdRangeInput): Promise<void> {
  const response = await http.put<{ success?: unknown }>(`${OVD_CONFIG}/${encodeURIComponent(id)}`, body(range), {
    silent: true,
    skipCancellation: true,
  });
  ok(response.data, 'Update');
}

export async function deleteOvdRange(http: HttpClient, id: string): Promise<void> {
  const response = await http.delete<{ success?: unknown }>(`${OVD_CONFIG}/${encodeURIComponent(id)}`, {
    silent: true,
    skipCancellation: true,
  });
  ok(response.data, 'Delete');
}

// ---- Sales Contribution and Top Sales -----------------------------------------------------------------

const splitRowsSchema = z.object({
  mp: z.array(record).catch([]),
  platform: z.array(record).catch([]),
  store: z.array(record).catch([]),
  currency_meta: currencyMeta,
});

/** Rows per split (Main Period rows carry `period`), as /sales-contributions and /visual-insights return them. */
export interface SplitRows {
  mp: Record<string, unknown>[];
  platform: Record<string, unknown>[];
  store: Record<string, unknown>[];
  meta: CurrencyMeta | null;
}

async function splitRows(
  http: HttpClient,
  url: string,
  params: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<SplitRows> {
  const response = await http.get<{ data?: unknown }>(url, { params, ...(signal ? { signal } : {}) });
  const data = response.data.data;
  rejectQueryPreview(data);
  const parsed = splitRowsSchema.parse(data ?? {});
  return {
    mp: parsed.mp,
    platform: parsed.platform,
    store: parsed.store,
    meta: (parsed.currency_meta ?? null) as CurrencyMeta | null,
  };
}

/** GET /v2/sales-operation-dashboard/sales-contributions: order, qty, NMV, net revenue (by brand type), OCR. */
export const fetchContributions = (http: HttpClient, params: SodParams, signal?: AbortSignal): Promise<SplitRows> =>
  splitRows(
    http,
    '/v2/sales-operation-dashboard/sales-contributions',
    { ...params, report_type: 'sales_contribution' },
    signal,
  );

/** GET /v2/sales-operation-dashboard/visual-insights: orders by one customer or order attribute (`split_element`). */
export const fetchVisualInsight = (
  http: HttpClient,
  params: SodParams,
  splitElement: string,
  signal?: AbortSignal,
): Promise<SplitRows> =>
  splitRows(
    http,
    '/v2/sales-operation-dashboard/visual-insights',
    { ...params, report_type: 'sales_contribution', split_element: splitElement, skip: 0, limit: 10 },
    signal,
  );

export type RankBy = 'brand' | 'category' | 'product';

export interface TopSalesResponse {
  rows: Record<string, unknown>[];
  grandTotal: Record<string, unknown> | null;
  meta: CurrencyMeta | null;
}

/** GET /v2/sales/top (`report_type=top_sales`): every row for one Rank By, and the grand total. */
export async function fetchTopSales(
  http: HttpClient,
  params: SodParams,
  rankBy: RankBy,
  signal?: AbortSignal,
): Promise<TopSalesResponse> {
  const response = await http.get<{ data?: unknown }>('/v2/sales/top', {
    params: { ...params, report_type: 'top_sales', group_by: rankBy, is_no_limit: true, skip: 0, limit: 10 },
    ...(signal ? { signal } : {}),
  });
  // Streamed by jarvis-api: the body is the payload itself or wrapped in `data`.
  const body = response.data as Record<string, unknown>;
  const data = 'recordsTotal' in body || Array.isArray(body['data']) ? body : body['data'];
  rejectQueryPreview(data);
  const parsed = summarySchema.parse(data ?? {});
  return {
    rows: parsed.data,
    grandTotal: parsed.data_footer?.grand_total ?? null,
    meta: (parsed.currency_meta ?? null) as CurrencyMeta | null,
  };
}

// ---- Footfall, Net Promotor Score, Customer Satisfaction (offline stores) ---------------------------------

export interface FootfallResponse {
  daily: Record<string, unknown>[];
  monthly: Record<string, unknown>[];
  yearly: Record<string, unknown>[];
}

const byObject = (data: unknown): Record<string, unknown> =>
  typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
const rowsOf = (value: unknown): Record<string, unknown>[] => listOf(record, value);

/** GET /v2/footfalls: store entries, orders and OCR per day, month and year (keys `<field>_<period>`). */
export async function fetchFootfall(
  http: HttpClient,
  params: SodParams,
  signal?: AbortSignal,
): Promise<FootfallResponse> {
  const response = await http.get<{ data?: unknown }>('/v2/footfalls', { params, ...(signal ? { signal } : {}) });
  const data = response.data.data;
  rejectQueryPreview(data);
  const d = byObject(data);
  return { daily: rowsOf(d['daily']), monthly: rowsOf(d['monthly']), yearly: rowsOf(d['yearly']) };
}

export interface NpsResponse {
  daily: Record<string, unknown>[];
  monthly: Record<string, unknown>[];
  yearly: Record<string, unknown>[];
  /** Responses per rating (`very happy` … `very angry`). */
  satisfaction: { rating: string; responses: number }[];
}

/** GET /v2/net-promotor-scores: NPS per store and period, and the Customer Satisfaction ratings. */
export async function fetchNps(http: HttpClient, params: SodParams, signal?: AbortSignal): Promise<NpsResponse> {
  const response = await http.get<{ data?: unknown }>('/v2/net-promotor-scores', {
    params,
    ...(signal ? { signal } : {}),
  });
  const data = response.data.data;
  rejectQueryPreview(data);
  const d = byObject(data);
  return {
    daily: rowsOf(d['net_promotor_scores_daily']),
    monthly: rowsOf(d['net_promotor_scores_monthly']),
    yearly: rowsOf(d['net_promotor_scores_yearly']),
    satisfaction: listOf(
      z.object({ rating: z.string(), total_response: z.union([z.string(), z.number()]).nullish() }),
      d['customer_satisfactions'],
    ).map((r) => ({ rating: r.rating, responses: Number(r.total_response ?? 0) || 0 })),
  };
}
