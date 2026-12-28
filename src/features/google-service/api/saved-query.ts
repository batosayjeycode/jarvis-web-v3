// Saved queries of the Data Generator (jarvis-api saved-query-google.js, MongoDB):
//   GET    /saved-query?is_load_all=1&filter=<json>  every match at once (paged and sorted locally).
//   POST   /saved-query                              { name, start_date, end_date, property_id, ... }
//   DELETE /saved-query/:id                          by Mongo `_id`.
// `filter` goes as a JSON string, as legacy's axios 0.26 sent it; jarvis-api accepts that form.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import { getData } from './common';

export const SAVED_QUERY_ENDPOINT = '/saved-query';

export interface SavedQuery {
  _id: string;
  id: number | null;
  name: string;
  account_id: string;
  property_id: string;
  dimensions: string[];
  metrics: string[];
  keywords: string;
  /** ISO instants. */
  start_date: string;
  end_date: string;
}

const optText = z
  .union([z.string(), z.number()])
  .transform(String)
  .nullish()
  .transform((v) => v ?? '')
  .catch('');
const savedSchema = z
  .object({
    _id: z.union([z.string(), z.number()]).transform(String),
    id: z.union([z.number(), z.string()]).transform(Number).nullish().catch(null),
    name: optText,
    account_id: optText,
    property_id: optText,
    dimensions: z.array(z.string()).nullish().catch([]),
    metrics: z.array(z.string()).nullish().catch([]),
    keywords: optText,
    start_date: optText,
    end_date: optText,
  })
  .transform((q): SavedQuery => ({
    ...q,
    id: q.id !== null && q.id !== undefined && Number.isFinite(q.id) ? q.id : null,
    dimensions: q.dimensions ?? [],
    metrics: q.metrics ?? [],
  }));
const listSchema = z.array(savedSchema).catch([]);

/** Mongo filter of the Saved Query list (legacy `onFetchDataSavedQuery`). */
export interface SavedQueryFilter {
  start_date?: { $gte: string };
  end_date?: { $lte: string };
  property_id: string;
  keywords?: { $regex: string; $options: 'i' };
}

export const fetchSavedQueries = (
  http: HttpClient,
  filter: SavedQueryFilter,
  signal?: AbortSignal,
): Promise<SavedQuery[]> =>
  getData(http, SAVED_QUERY_ENDPOINT, { is_load_all: 1, filter: JSON.stringify(filter) }, listSchema, signal);

export interface NewSavedQuery {
  name: string;
  start_date: string;
  end_date: string;
  property_id: string;
  dimensions: string[];
  metrics: string[];
  keywords?: string;
  source: 'analytics';
}

const okSchema = z.object({ success: z.boolean().catch(false) }).catchall(z.unknown());

async function ok(request: Promise<{ data: unknown }>): Promise<void> {
  const response = await request;
  if (!okSchema.parse(response.data ?? {}).success) throw new Error('The server did not confirm the change.');
}

export const saveQuery = (http: HttpClient, query: NewSavedQuery): Promise<void> =>
  ok(http.post(SAVED_QUERY_ENDPOINT, query, { silent: true, skipCancellation: true }));

export const deleteSavedQuery = (http: HttpClient, id: string): Promise<void> =>
  ok(http.delete(`${SAVED_QUERY_ENDPOINT}/${encodeURIComponent(id)}`, { silent: true, skipCancellation: true }));
