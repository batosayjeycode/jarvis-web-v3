// Where search logs come from (legacy store/resources/v2 `getV2TrackerSources`): GET /v2/tracker-sources answers
// the distinct `log_from` values (sociolla, soco, …). One fetch and one cache entry per country.

import type { HttpClient } from '@/platform/http';

export const trackerSourcesQueryKey = (country: string): readonly unknown[] => [
  'resources',
  'tracker-sources',
  country,
];

/** The distinct raw values, in the API's order. */
export async function fetchTrackerSources(http: HttpClient, signal?: AbortSignal): Promise<string[]> {
  const response = await http.get<{ data?: unknown }>('/v2/tracker-sources', {
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  const data = response.data.data;
  const values = Array.isArray(data) ? data.filter((v): v is string => typeof v === 'string' && v !== '') : [];
  return [...new Set(values)];
}
