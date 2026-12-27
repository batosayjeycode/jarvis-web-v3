// The Search form: the year range (legacy `filter.start_year` / `filter.end_year`). The URL keeps the
// last searched range in the legacy keys, so old links and reloads refill the form.

import type { LocationQuery } from 'vue-router';

export interface SssgFilters {
  /** Four digits, kept as typed so the form can show what the user entered. */
  startYear: string;
  endYear: string;
}

/** Request params for GET /v2/sinclair/sssg-rules (paging is added by the API module). */
export interface SssgParams {
  start_year: string;
  end_year: string;
}

/** More years than this would add a column each; legacy had no limit (a typo like 1026 made 1,000). */
export const MAX_YEARS = 20;

/** Legacy defaults: the current year and the two before it. `today` is `yyyy-MM-dd`. */
export function defaultFilters(today: string): SssgFilters {
  const year = Number(today.slice(0, 4));
  return { startYear: String(year - 2), endYear: String(year) };
}

const queryString = (value: LocationQuery[string] | undefined): string | null =>
  typeof value === 'string' ? value : null;

export function filtersFromQuery(query: LocationQuery, defaults: SssgFilters): SssgFilters {
  return {
    startYear: queryString(query.start_year) ?? defaults.startYear,
    endYear: queryString(query.end_year) ?? defaults.endYear,
  };
}

export function filtersToQuery(filters: SssgFilters): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.startYear.trim()) query.start_year = filters.startYear.trim();
  if (filters.endYear.trim()) query.end_year = filters.endYear.trim();
  return query;
}

export interface FilterErrors {
  startYear?: string;
  endYear?: string;
}

const YEAR = /^\d{4}$/;

/** Field errors; an empty object means the form can be searched. */
export function validateFilters(filters: SssgFilters): FilterErrors {
  const start = filters.startYear.trim();
  const end = filters.endYear.trim();
  const errors: FilterErrors = {};
  if (!YEAR.test(start)) errors.startYear = 'Enter a 4-digit year.';
  if (!YEAR.test(end)) errors.endYear = 'Enter a 4-digit year.';
  if (errors.startYear || errors.endYear) return errors;
  if (Number(end) < Number(start)) errors.endYear = 'The end year must be the same as or after the start year.';
  else if (Number(end) - Number(start) + 1 > MAX_YEARS) errors.endYear = `Choose at most ${MAX_YEARS} years.`;
  return errors;
}

export const isSearchable = (filters: SssgFilters): boolean => Object.keys(validateFilters(filters)).length === 0;

/** The years of a valid range, oldest first (one "Comp store" column each). */
export function yearsOf(filters: SssgFilters): number[] {
  const start = Number(filters.startYear.trim());
  const end = Number(filters.endYear.trim());
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export const requestParams = (filters: SssgFilters): SssgParams => ({
  start_year: filters.startYear.trim(),
  end_year: filters.endYear.trim(),
});
