// Audience Overview (legacy google-services/audience-overview.vue), under /digital-marketings/google-analytics/:
//   visitors-pageviews     [{ date: yyyyMMdd, pageviews, visitors }], one per day (the chart).
//   top-browsers, top-operating-systems, top-mobile-devices
//                          `is_load_all=1`: every row at once (DE-12376); paged and sorted locally.
//   most-visited-pages     the one capped report: it may hold more than 10,000 rows, so it loads in
//                          windows of at most 10,000 (`skip`/`limit`, the route's limit cap) in a server order
//                          (`order_by`/`order_by_type`), as legacy's DE-12309 windowed fetch.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import type { DatasetPage, DatasetSort, DatasetSource } from '@/platform/data';
import type { GaScopeParams } from '../model/filters';
import { getData, gaRow, pagedRows, type GaRow } from './common';

export const GA_BASE = '/digital-marketings/google-analytics/';
export const AUDIENCE_ROLE = 'digital-marketing.audience-overview';
/** The route's `limit` cap (sociolla-core qsParserConfig) and legacy `limitAllData`. */
export const MOST_VISITED_MAX_LIMIT = 10_000;

export interface AudienceReport {
  key: 'topBrowsers' | 'topOs' | 'topMobileDevices';
  endpoint: string;
  title: string;
  textKeys: readonly string[];
  /** The metric; legacy orders the rows by it, highest first, without marking a column as sorted. */
  metric: string;
}

export const LOAD_ALL_REPORTS: readonly AudienceReport[] = [
  {
    key: 'topBrowsers',
    endpoint: 'top-browsers',
    title: 'Most Browsers Used',
    textKeys: ['browser'],
    metric: 'sessions',
  },
  {
    key: 'topOs',
    endpoint: 'top-operating-systems',
    title: 'Most Operating-System Used',
    textKeys: ['operating_system'],
    metric: 'sessions',
  },
  {
    key: 'topMobileDevices',
    endpoint: 'top-mobile-devices',
    title: 'Most Mobile Device Used',
    textKeys: ['brand', 'model', 'info'],
    metric: 'sessions',
  },
];

const viewsSchema = z.array(gaRow).catch([]);

export const fetchVisitorsPageviews = (
  http: HttpClient,
  params: GaScopeParams,
  signal?: AbortSignal,
): Promise<GaRow[]> => getData(http, `${GA_BASE}visitors-pageviews`, { ...params }, viewsSchema, signal);

export async function fetchLoadAllReport(
  http: HttpClient,
  report: AudienceReport,
  params: GaScopeParams,
  signal?: AbortSignal,
): Promise<GaRow[]> {
  const page = await getData(http, `${GA_BASE}${report.endpoint}`, { ...params, is_load_all: 1 }, pagedRows, signal);
  return page.data;
}

export const MOST_VISITED_COLUMNS = ['url', 'pagetitle', 'pageviews'] as const;
const metricOf = (row: GaRow): number => Number(row.pageviews) || 0;

/** Most Visited Pages as a chunked source. With no column sort, the order is legacy's default: pageviews, highest first. */
export function mostVisitedSource(http: HttpClient, params: GaScopeParams): DatasetSource<GaRow> {
  return {
    range: async (skip, limit, signal, sort: DatasetSort | null): Promise<DatasetPage<GaRow>> => {
      const order = sort
        ? { order_by: sort.key, order_by_type: sort.direction }
        : { order_by: 'pageviews', order_by_type: 'desc' };
      const page = await getData(
        http,
        `${GA_BASE}most-visited-pages`,
        { ...params, ...order, skip, limit },
        pagedRows,
        signal,
      );
      return { rows: page.data, total: page.recordsTotal };
    },
    maxLimit: MOST_VISITED_MAX_LIMIT,
    canSortOnServer: (sort) => (MOST_VISITED_COLUMNS as readonly string[]).includes(sort.key),
    defaultCompare: (a, b) => metricOf(b) - metricOf(a),
  };
}
