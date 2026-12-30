// GET /v2/search/report (legacy all-sociolla/search-report.vue `doFetchData`): one answer with the top keywords
// (`list_report`, most searched first, at most `top_n`) and their searches per period (`timeline_report`).
// Parsed with Zod; unknown fields are ignored and a malformed row is dropped.

import { z } from 'zod';
import { legacyToFixed } from '@/platform/format/number';
import { rejectQueryPreview, type HttpClient } from '@/platform/http';
import type { SearchParams } from '../model/filters';
import type { KeywordRow, SearchReport, TimelineRow } from '../model/report';

export const ROLE_KEY = 'all-sociolla.keyword-log-trend';
export const ENDPOINT = '/v2/search/report';

const count = z.union([z.string(), z.number(), z.null(), z.undefined()]).transform((v) => Number(v ?? 0) || 0);
const text = z.union([z.string(), z.number()]).transform(String);

const listRow = z.object({ keyword: text, total_search: count, total_clicked: count });
const timelineRow = z.object({ keyword: text, per: text, total_search: count });

const rowsOf = <T>(schema: z.ZodType<T>, value: unknown): T[] =>
  (Array.isArray(value) ? value : []).flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });

export async function fetchSearchReport(
  http: HttpClient,
  params: SearchParams,
  signal?: AbortSignal,
): Promise<SearchReport> {
  const response = await http.get<{ data?: unknown }>(ENDPOINT, { params, ...(signal ? { signal } : {}) });
  const data = response.data.data;
  rejectQueryPreview(data);
  const body = (data ?? {}) as { list_report?: unknown; timeline_report?: unknown };
  const rows: KeywordRow[] = rowsOf(listRow, body.list_report).map((r, i) => ({
    id: String(i + 1),
    rank: i + 1,
    keyword: r.keyword,
    total_search: r.total_search,
    total_clicked: r.total_clicked,
    // Legacy: toFixed(total_clicked / total_search * 100), rounded to 2 places.
    percent: r.total_search ? Number(legacyToFixed((r.total_clicked / r.total_search) * 100)) || 0 : 0,
  }));
  const timeline: TimelineRow[] = rowsOf(timelineRow, body.timeline_report);
  return { rows, timeline };
}
