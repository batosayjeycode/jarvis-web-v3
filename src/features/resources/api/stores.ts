// Store list shared by pages that filter by store (legacy store/resources/v2 `getV2Stores`). One fetch
// and one cache entry per country, whichever page asks first: pages must use `storesQueryKey` with
// `fetchStores`, so the cached value always has this shape.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';

const storeSchema = z.object({
  id: z.union([z.number(), z.string()]),
  id_store: z.string(),
  store_name: z.string().nullish(),
  store_alias: z.string().nullish(),
});

export interface StoreOption {
  id: number | string;
  id_store: string;
  /** Legacy label: `name (alias)`. */
  store_name: string;
  store_alias: string;
}

export const storesQueryKey = (country: string): readonly unknown[] => ['resources', 'stores', country];

/** GET /v2/store/list → stores labelled `name (alias)` like legacy. Rows that fail the contract are dropped. */
export async function fetchStores(http: HttpClient, signal?: AbortSignal): Promise<StoreOption[]> {
  const response = await http.get<{ data?: unknown }>('/v2/store/list', {
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  const list = Array.isArray(response.data.data) ? (response.data.data as unknown[]) : [];
  return list.flatMap((item) => {
    const parsed = storeSchema.safeParse(item);
    if (!parsed.success) return [];
    const { id, id_store, store_name, store_alias } = parsed.data;
    return [{ id, id_store, store_name: `${store_name ?? ''} (${store_alias ?? ''})`, store_alias: store_alias ?? '' }];
  });
}
