// Column filters (legacy table-header searches). Legacy sent them to the server; v3 already holds every
// row of the searched years (ADR-015), so they filter the loaded rows instantly and send nothing. Like the
// sort and the page, they are view state: not written to the URL. An old link's keys fill them once.

import type { LocationQuery } from 'vue-router';
import { openingDay, type SssgRow } from './rows';

export interface SssgRefine {
  storeId: string;
  storeName: string;
  country: string;
  /** Opening on or after / on or before, inclusive `yyyy-MM-dd`; '' leaves that end open (legacy). */
  openingFrom: string;
  openingTo: string;
  activeOnly: boolean;
  /** Only stores that are comp stores in every one of these years. */
  compYears: readonly number[];
}

export const emptyRefine = (): SssgRefine => ({
  storeId: '',
  storeName: '',
  country: '',
  openingFrom: '',
  openingTo: '',
  activeOnly: false,
  compYears: [],
});

export const isRefined = (r: SssgRefine): boolean =>
  Boolean(
    r.storeId.trim() ||
    r.storeName.trim() ||
    r.country.trim() ||
    r.openingFrom ||
    r.openingTo ||
    r.activeOnly ||
    r.compYears.length,
  );

const str = (value: LocationQuery[string] | undefined): string => (typeof value === 'string' ? value : '');
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Legacy URL keys: store_id, store_name, country, opening_start_date + opening_end_date, is_active, comp_YYYY. */
export function refineFromQuery(query: LocationQuery): SssgRefine {
  const day = (value: string): string => (DAY.test(value) ? value : '');
  return {
    storeId: str(query.store_id),
    storeName: str(query.store_name),
    country: str(query.country),
    openingFrom: day(str(query.opening_start_date)),
    openingTo: day(str(query.opening_end_date)),
    activeOnly: str(query.is_active) === 'true',
    compYears: Object.keys(query)
      .filter((k) => /^comp_\d{4}$/.test(k) && str(query[k]) === 'true')
      .map((k) => Number(k.slice(5)))
      .sort((a, b) => a - b),
  };
}

const contains = (text: string, needle: string): boolean => {
  const n = needle.trim().toLowerCase();
  return n === '' || text.toLowerCase().includes(n);
};

/**
 * Rows matching every column filter. Same rules as the API: case-insensitive "contains" for the text
 * columns, an inclusive date range, "Yes" for active, and comp store in each checked year. Years outside
 * the searched range are ignored.
 */
export function applyRefine(
  rows: readonly SssgRow[],
  refine: SssgRefine,
  years: readonly number[],
): readonly SssgRow[] {
  if (!isRefined(refine)) return rows;
  const comps = refine.compYears.filter((y) => years.includes(y));
  return rows.filter((row) => {
    if (!contains(row.store_id, refine.storeId)) return false;
    if (!contains(row.store_name, refine.storeName)) return false;
    if (!contains(row.country, refine.country)) return false;
    if (refine.activeOnly && row.is_active !== 'Yes') return false;
    if (refine.openingFrom || refine.openingTo) {
      const day = openingDay(row.opening_date);
      if (day === null) return false;
      if (refine.openingFrom && day < refine.openingFrom) return false;
      if (refine.openingTo && day > refine.openingTo) return false;
    }
    return comps.every((y) => row.comp[y] === true);
  });
}
