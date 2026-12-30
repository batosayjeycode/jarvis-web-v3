// GET /v2/soco/{newsfeed,review,user-alltime,user,product}-report (legacy soco/dashboard.vue
// `doFetchDataReportType`). Every report takes the same filters and answers once with all its data (the product
// report streams every reviewed product, brand and category). Parsed with Zod; unknown fields are ignored.

import { z } from 'zod';
import { legacyToFixed } from '@/platform/format/number';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';
import type { SocoParams } from '../model/filters';
import type {
  NewsfeedReport,
  ProductReport,
  ReviewReport,
  TopRow,
  UserAllTimeReport,
  UserReport,
} from '../model/report';

export const ROLE_KEY = 'soco.dashboard-widget';
export const ENDPOINT = '/v2/soco/';

export type ReportType = 'newsfeed-report' | 'review-report' | 'user-alltime-report' | 'user-report' | 'product-report';

const count = z.union([z.string(), z.number(), z.null()]).catch(0);
const monthRows = z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null()]))).catch([]);

const newsfeedSchema = z.object({
  total_article: count,
  total_video: count,
  total_photo: count,
  total_collection: count,
  total_vote: count,
  total_community_article: count,
  total_non_community_article: count,
  total_community_video: count,
  total_non_community_video: count,
  period_newsfeed: monthRows,
});

const reviewSchema = z.object({
  total_review: count,
  total_trusted_review: count,
  total_product_reviewed: count,
  total_unique_user_reviewing: count,
  average_review_per_sku: count,
  period_review: monthRows,
});

const allTimeSchema = z.object({
  total_registered_user_all_time: count,
  total_completed_bp_all_time: count,
  review_all_time: count,
});

const userSchema = z.object({ total_registered_user: count, total_completed_bp: count, detail_user: monthRows });

const topRows = (nameKey: string) =>
  z
    .array(z.record(z.string(), z.unknown()))
    .catch([])
    .transform((rows): TopRow[] =>
      rows.map((r, i) => {
        const name = r[nameKey];
        return {
          id: String(i + 1),
          // Legacy: the rank is the position in the API's order (most reviews first).
          rank: i + 1,
          name: typeof name === 'string' ? name : typeof name === 'number' ? String(name) : '',
          total_review: Number(legacyToFixed(r.total_review_all)) || 0,
          average_rating: Number(legacyToFixed(r.avg_rating_all)) || 0,
        };
      }),
    );

const productSchema = z.object({
  product_by_total: topRows('product_name'),
  brand_by_total: topRows('brand'),
  category_by_total: topRows('category_default'),
});

async function get(http: HttpClient, type: ReportType, params: SocoParams, signal?: AbortSignal): Promise<unknown> {
  // Five reports run at once: none may cancel another (legacy skipCancellation).
  const response = await http.get<{ data?: unknown }>(ENDPOINT + type, {
    params,
    skipCancellation: true,
    ...(signal ? { signal } : {}),
  });
  const data = response.data.data;
  rejectQueryPreview(data);
  return data ?? {};
}

export const fetchNewsfeed = async (http: HttpClient, p: SocoParams, s?: AbortSignal): Promise<NewsfeedReport> =>
  newsfeedSchema.parse(await get(http, 'newsfeed-report', p, s));
export const fetchReview = async (http: HttpClient, p: SocoParams, s?: AbortSignal): Promise<ReviewReport> =>
  reviewSchema.parse(await get(http, 'review-report', p, s));
export const fetchUserAllTime = async (http: HttpClient, p: SocoParams, s?: AbortSignal): Promise<UserAllTimeReport> =>
  allTimeSchema.parse(await get(http, 'user-alltime-report', p, s));
export const fetchUser = async (http: HttpClient, p: SocoParams, s?: AbortSignal): Promise<UserReport> =>
  userSchema.parse(await get(http, 'user-report', p, s));
export const fetchProduct = async (http: HttpClient, p: SocoParams, s?: AbortSignal): Promise<ProductReport> =>
  productSchema.parse(await get(http, 'product-report', p, s));
