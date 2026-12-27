// One row per store with SSSG rules, and how it is shown, sorted and exported (legacy
// tableStructureSameStoreSalesGrowth). Columns: store, opening date, country, active, then one
// "comp store" flag per year of the searched range.

import type { DataColumn } from '@/ui/primitives';

export interface SssgRow {
  /** Unique per row: the store id. */
  id: string;
  store_id: string;
  /** `store (alias)`. */
  store_name: string;
  /** ISO timestamp of the opening date, or null. */
  opening_date: string | null;
  country: string;
  /** 'Yes' / 'No', as the API sends it. */
  is_active: string;
  /** Year → comp store in that year. Every searched year has an entry. */
  comp: Readonly<Record<number, boolean>>;
}

const compKey = (year: number): string => `comp_${String(year)}`;
export const yearOfCompKey = (key: string): number | null => (/^comp_\d{4}$/.test(key) ? Number(key.slice(5)) : null);

export function columns(years: readonly number[]): DataColumn[] {
  return [
    { key: 'store_id', label: 'Store Id', sortable: true },
    { key: 'store_name', label: 'Store Name', sortable: true },
    { key: 'opening_date', label: 'Opening Date', sortable: true },
    { key: 'country', label: 'Country', sortable: true },
    { key: 'is_active', label: 'Is Active', sortable: true },
    ...years.map((y) => ({ key: compKey(y), label: `Comp Store ${String(y)}`, sortable: true })),
  ];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function utcDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Legacy `formatdate(value, 'DD/MMM/YYYY')`: the date in UTC, English month names. */
export function formatOpeningDate(value: string | null): string {
  const d = utcDate(value);
  if (!d) return '';
  return `${String(d.getUTCDate()).padStart(2, '0')}/${MONTHS[d.getUTCMonth()] ?? ''}/${String(d.getUTCFullYear())}`;
}

/** The opening date as `yyyy-MM-dd` (the shown date), for the date-range filter. */
export function openingDay(value: string | null): string | null {
  const d = utcDate(value);
  if (!d) return null;
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${String(d.getUTCFullYear())}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

const yesNo = (flag: boolean | undefined): string => (flag ? 'Yes' : 'No');

export function cellText(row: SssgRow, key: string): string {
  const year = yearOfCompKey(key);
  if (year !== null) return yesNo(row.comp[year]);
  switch (key) {
    case 'store_id':
      return row.store_id;
    case 'store_name':
      return row.store_name;
    case 'opening_date':
      return formatOpeningDate(row.opening_date);
    case 'country':
      return row.country;
    case 'is_active':
      return row.is_active;
    default:
      return '';
  }
}

/** Sort value of a column (useClientDataset `valueFor`): comp flags sort No before Yes, like the API. */
export function sortValue(row: SssgRow, key: string): unknown {
  const year = yearOfCompKey(key);
  if (year !== null) return row.comp[year] ? 1 : 0;
  if (key === 'opening_date') return row.opening_date;
  return cellText(row, key);
}

/** CSV rows (header first) for the rows as shown: filtered and sorted. */
export function exportRows(rows: readonly SssgRow[], years: readonly number[]): string[][] {
  const cols = columns(years);
  return [cols.map((c) => c.label), ...rows.map((row) => cols.map((c) => cellText(row, c.key)))];
}
