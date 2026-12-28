// GET /digital-marketings/google-analytics/properties (legacy component/ga-data-filter.vue): every GA4 property
// the Jarvis service account can see, across all its accounts. Shared by all four tabs.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import type { GaProperty } from '../model/filters';
import { getData } from './common';

export const PROPERTIES_ENDPOINT = '/digital-marketings/google-analytics/properties';

const schema = z.array(
  z
    .object({ id: z.union([z.string(), z.number()]).transform(String), name: z.string().catch('') })
    .transform((p): GaProperty => ({ id: p.id, name: p.name || p.id })),
);

export const propertiesQueryKey = ['google-service', 'properties'] as const;

export const fetchProperties = (http: HttpClient, signal?: AbortSignal): Promise<GaProperty[]> =>
  getData(http, PROPERTIES_ENDPOINT, {}, schema, signal);
