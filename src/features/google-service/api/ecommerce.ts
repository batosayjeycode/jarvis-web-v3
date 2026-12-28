// Ecommerce Overview (legacy google-services/ecommerce-overview.vue): two GA4 reports per Generate.
//   GET /analytics/internal-promotion-views  [{ date: yyyyMMdd, internalPromotionViews }], one per day.
//   GET /analytics/internal-promotion-list   { data: [...] } with `is_load_all=1`: every promotion, in the
//                                            API's order (revenue, then views, highest first).

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import type { GaScopeParams } from '../model/filters';
import { getData, gaRow, type GaRow } from './common';

export const PROMOTION_VIEWS_ENDPOINT = '/analytics/internal-promotion-views';
export const PROMOTION_LIST_ENDPOINT = '/analytics/internal-promotion-list';
export const ECOMMERCE_ROLE = 'digital-marketing.ecommerce-overview';

const viewsSchema = z.array(gaRow).catch([]);
const listSchema = z.object({ data: z.array(gaRow).catch([]) }).transform((d) => d.data);

export const fetchPromotionViews = (http: HttpClient, params: GaScopeParams, signal?: AbortSignal): Promise<GaRow[]> =>
  getData(http, PROMOTION_VIEWS_ENDPOINT, { ...params }, viewsSchema, signal);

export const fetchPromotionList = (http: HttpClient, params: GaScopeParams, signal?: AbortSignal): Promise<GaRow[]> =>
  getData(http, PROMOTION_LIST_ENDPOINT, { ...params, is_load_all: 1 }, listSchema, signal);
