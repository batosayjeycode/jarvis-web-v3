// City and province lists shared by pages that filter by area (legacy store/resources/v2 `getV2LocalCities`,
// `getV2LocalProvinces`), and the acquisition sources (`getV2RegistrationFunnels`). One fetch and one cache
// entry per country, whichever page asks first: use the query keys with their fetchers.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';

/** A city or province: its id (what the API filters by) and its name. */
export interface PlaceOption {
  id: string;
  name: string;
}

const id = z.union([z.string(), z.number()]).transform(String);
const citySchema = z.object({ id, city: z.string().nullish(), city_view: z.string().nullish() });
const provinceSchema = z.object({ id, province: z.string().nullish() });

export const citiesQueryKey = (country: string): readonly unknown[] => ['resources', 'cities', country];
export const provincesQueryKey = (country: string): readonly unknown[] => ['resources', 'provinces', country];
export const acquisitionSourcesQueryKey = (country: string): readonly unknown[] => [
  'resources',
  'acquisition-sources',
  country,
];

async function list(http: HttpClient, url: string, signal?: AbortSignal): Promise<unknown[]> {
  const response = await http.get<{ data?: unknown }>(url, {
    params: { length: 2000 },
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  return Array.isArray(response.data.data) ? (response.data.data as unknown[]) : [];
}

/** GET /v2/b2c/cities (legacy label: the city name). Rows that fail the contract are dropped. */
export async function fetchCities(http: HttpClient, signal?: AbortSignal): Promise<PlaceOption[]> {
  return (await list(http, '/v2/b2c/cities', signal)).flatMap((item) => {
    const parsed = citySchema.safeParse(item);
    return parsed.success ? [{ id: parsed.data.id, name: parsed.data.city ?? parsed.data.city_view ?? '' }] : [];
  });
}

/** GET /v2/b2c/provinces. */
export async function fetchProvinces(http: HttpClient, signal?: AbortSignal): Promise<PlaceOption[]> {
  return (await list(http, '/v2/b2c/provinces', signal)).flatMap((item) => {
    const parsed = provinceSchema.safeParse(item);
    return parsed.success ? [{ id: parsed.data.id, name: parsed.data.province ?? '' }] : [];
  });
}

/** GET /v2/user-acquisition-source/list → the distinct raw values, in the API's order (legacy `uniqBy`). */
export async function fetchAcquisitionSources(http: HttpClient, signal?: AbortSignal): Promise<string[]> {
  const values = (await list(http, '/v2/user-acquisition-source/list', signal)).flatMap((item) => {
    const v = (item as { acquisition_source?: unknown } | null)?.acquisition_source;
    return typeof v === 'string' && v !== '' ? [v] : [];
  });
  return [...new Set(values)];
}
