// The GA4 property list: supporting data shared by every tab, fetched once per session (legacy fetched it on
// every tab mount). The first property is the default, as legacy ga-data-filter picks it.

import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { fetchProperties, propertiesQueryKey } from '../api/properties';
import type { GaProperty } from '../model/filters';

export function useGaProperties(): UseQueryReturnType<GaProperty[], Error> {
  const session = useSessionStore();
  return useQuery({
    queryKey: propertiesQueryKey,
    queryFn: ({ signal }) => fetchProperties(session.http(), signal),
    staleTime: Infinity,
  });
}
