// The Search form (legacy filter-form with filters keyword, filter_by, keyword_filter, active_in). The URL
// keeps the last searched filters in the legacy keys and format, so old links and reloads refill the form.

import type { LocationQuery } from 'vue-router';
import { startCase } from 'lodash-es';
import { isTagColumn, TAG_COLUMNS, type TagColumn } from './columns';

export interface SocoFilters {
  /** Free-text terms, any of which must match (backend: product, EAN, category, brand, tree, reference). */
  keywords: string[];
  /** The tag column the Keyword Filter terms apply to. */
  filterBy: TagColumn;
  /** Free-text terms, any of which the Filter By column must contain. */
  keywordFilter: string[];
  /** Channel values (`sociolla`, or `sociolla_vn` outside Indonesia); none = no channel filter at all. */
  activeIn: string[];
}

export interface Option {
  value: string;
  label: string;
}

export const FILTER_BY_OPTIONS: readonly Option[] = TAG_COLUMNS.map((value) => ({ value, label: startCase(value) }));

/** Legacy getActiveInOptions: every channel in Indonesia; Sociolla, Offline and Event elsewhere, suffixed. */
export function activeInOptions(country: string): Option[] {
  const values =
    country === 'id'
      ? ['sociolla', 'review', 'offline', 'lilla', 'event']
      : ['sociolla', 'offline', 'event'].map((v) => `${v}_${country}`);
  return values.map((value) => ({ value, label: startCase(value) }));
}

/** Legacy defaults: Filter By "Level 1 Category", Active In Sociolla (of the active country). */
export function defaultFilters(country: string): SocoFilters {
  return {
    keywords: [],
    filterBy: 'level_1_category',
    keywordFilter: [],
    activeIn: [country === 'id' ? 'sociolla' : `sociolla_${country}`],
  };
}

const str = (value: LocationQuery[string] | undefined): string | undefined => {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' && first !== '' ? first : undefined;
};

/** A JSON list (legacy jsonStringify), or a plain value as a one-item list. */
function jsonValue(value: LocationQuery[string] | undefined): unknown[] {
  const s = str(value);
  if (s === undefined) return [];
  try {
    const parsed: unknown = JSON.parse(s);
    return Array.isArray(parsed) ? (parsed as unknown[]) : [parsed];
  } catch {
    return [s];
  }
}

const terms = (value: LocationQuery[string] | undefined): string[] =>
  jsonValue(value).flatMap((t) => (typeof t === 'string' && t.trim() ? [t] : typeof t === 'number' ? [String(t)] : []));

/** Active In from the URL: `[{label,value}]`, a single `{label,value}` (legacy), or plain values. */
function activeInFrom(value: LocationQuery[string] | undefined, allowed: readonly Option[]): string[] {
  const values = jsonValue(value).flatMap((v) => {
    if (typeof v === 'string') return [v];
    if (typeof v === 'object' && v !== null && typeof (v as { value?: unknown }).value === 'string')
      return [(v as { value: string }).value];
    return [];
  });
  return allowed.filter((o) => values.includes(o.value)).map((o) => o.value);
}

/**
 * URL → filters, over the defaults. Active In keeps its default only on a URL that was never searched:
 * legacy dropped an emptied Active In from the URL and used `t` to know a search had happened.
 */
export function filtersFromQuery(query: LocationQuery, country: string): SocoFilters {
  const defaults = defaultFilters(country);
  const filterBy = str(query.filter_by);
  const searched = 'active_in' in query || str(query.t) !== undefined;
  return {
    keywords: terms(query.keyword),
    filterBy: filterBy && isTagColumn(filterBy) ? filterBy : defaults.filterBy,
    keywordFilter: terms(query.keyword_filter),
    activeIn: searched ? activeInFrom(query.active_in, activeInOptions(country)) : defaults.activeIn,
  };
}

/** Filters → URL (legacy keys and JSON format). Active In is always written, so an empty choice survives. */
export function filtersToQuery(filters: SocoFilters, country: string): Record<string, string> {
  const labels = new Map(activeInOptions(country).map((o) => [o.value, o.label]));
  const query: Record<string, string> = { filter_by: filters.filterBy };
  if (filters.keywords.length) query.keyword = JSON.stringify(filters.keywords);
  if (filters.keywordFilter.length) query.keyword_filter = JSON.stringify(filters.keywordFilter);
  query.active_in = JSON.stringify(filters.activeIn.map((value) => ({ label: labels.get(value) ?? value, value })));
  return query;
}

/** Request params for GET /v2/soco-product-tags (legacy getFinalParam); empty lists are not sent. */
export interface SocoParams {
  filter_by: TagColumn;
  keywords?: string[];
  keyword_filter?: string[];
  active_in?: string[];
}

export function requestParams(filters: SocoFilters): SocoParams {
  return {
    filter_by: filters.filterBy,
    ...(filters.keywords.length ? { keywords: [...filters.keywords] } : {}),
    ...(filters.keywordFilter.length ? { keyword_filter: [...filters.keywordFilter] } : {}),
    ...(filters.activeIn.length ? { active_in: [...filters.activeIn] } : {}),
  };
}
