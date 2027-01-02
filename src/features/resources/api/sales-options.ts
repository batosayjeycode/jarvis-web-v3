// Platform, order type and brand lists shared by pages that filter sales (legacy store/resources/v2
// `getV2Platforms`, `getV2OrderTypes`, `getV2Brand` with `is_show_all`). One fetch and one cache entry per
// country, whichever page asks first: always use these keys with these fetchers, so the cache has one shape.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';

const listOf = <T>(schema: z.ZodType<T>, value: unknown): T[] =>
  (Array.isArray(value) ? (value as unknown[]) : []).flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });

export interface PlatformOption {
  order_platform: string;
  business_unit: string | null;
}

export const platformsQueryKey = (country: string): readonly unknown[] => ['resources', 'platforms', country];

/** GET /v2/platforms: `order_platform` values (what the reports filter by) and their business unit. */
export async function fetchPlatforms(http: HttpClient, signal?: AbortSignal): Promise<PlatformOption[]> {
  const response = await http.get<{ data?: unknown }>('/v2/platforms', {
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  return listOf(z.object({ order_platform: z.string(), business_unit: z.string().nullish() }), response.data.data).map(
    (p) => ({ order_platform: p.order_platform, business_unit: p.business_unit ?? null }),
  );
}

export const orderTypesQueryKey = (country: string): readonly unknown[] => ['resources', 'b2c-order-types', country];

/** GET /v2/b2c/order-types: the order type names. */
export async function fetchOrderTypes(http: HttpClient, signal?: AbortSignal): Promise<string[]> {
  const response = await http.get<{ data?: unknown }>('/v2/b2c/order-types', {
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  return listOf(z.object({ order_type: z.string() }), response.data.data).map((o) => o.order_type);
}

export interface BrandOption {
  /** The brand's MySQL id (what most reports filter by). */
  id: number | string;
  /** Its Mongo id (what the Export Report queries filter by). */
  id_brand: string;
  brand: string;
}

export const brandsQueryKey = (country: string): readonly unknown[] => ['resources', 'brands', country];

const brandSchema = z.object({
  id: z.union([z.number(), z.string()]),
  id_brand: z.string().nullish(),
  brand: z.string(),
});

/** GET /v2/brands/list-name?length=5000&is_show_all=true; rows without a name are dropped (legacy). */
export async function fetchBrands(http: HttpClient, signal?: AbortSignal): Promise<BrandOption[]> {
  const response = await http.get<{ data?: unknown }>('/v2/brands/list-name', {
    params: { length: 5000, is_show_all: true },
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  return listOf(brandSchema, response.data.data).map((b) => ({ id: b.id, id_brand: b.id_brand ?? '', brand: b.brand }));
}
