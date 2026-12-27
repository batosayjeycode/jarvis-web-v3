import { QueryClient } from '@tanstack/vue-query';

/**
 * The single QueryClient. Domain policies (staleTime/gcTime per data type) arrive in P2-CACHE-01.
 * `retry: 0` matches legacy, which never re-sends a failed request (spec 03 §6, decision D-06).
 * No focus or reconnect refetch: nothing loads unless the user asks (ADR-014). Main data never goes
 * through useQuery at all; see ./search.ts.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: 0, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 0 },
      mutations: { retry: 0 },
    },
  });
}
