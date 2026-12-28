// GET /analytics/influencer-list/ (legacy google-services/influencer-performance.vue, "User Traffic"). With
// `is_load_all=1` the answer holds every row (DE-12376), in the API's order (Source / Medium ascending); paging,
// sorting and totals are local. Without it, plus the worker fields, it queues the background CSV.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import type { GaScopeParams } from '../model/filters';
import { getData, gaRow, type GaRow } from './common';

export const TRAFFIC_ENDPOINT = '/analytics/influencer-list/';
export const TRAFFIC_ROLE = 'digital-marketing.influencer-perf';

export interface TrafficParams extends GaScopeParams {
  source_keywords?: string;
  campaign_keywords?: string;
}

const schema = z.object({ data: z.array(gaRow).catch([]) }).transform((d) => d.data);

export const fetchTraffic = (http: HttpClient, params: TrafficParams, signal?: AbortSignal): Promise<GaRow[]> =>
  getData(http, TRAFFIC_ENDPOINT, { ...params, is_load_all: 1 }, schema, signal);
