// Value formats shared by the Google Service tables and charts, reproducing legacy cell types.

import { formatPrice } from '@/platform/format/number';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** GA4 `yyyyMMdd` → legacy chart label `DD-MMM-YYYY` (moment `DD-MMM-YYYY`); other text is returned as is. */
export function gaDateLabel(value: string): string {
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && month ? `${match[3]}-${month}-${match[1]}` : value;
}

/** A GA4 metric value (a numeric string) as a number; anything else is 0, as legacy's sums treat it. */
export const toNumber = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Legacy cell type `price`: rounded and grouped with '.', no symbol. */
export const formatCount = (v: unknown): string => formatPrice(v);

/** Two decimals, grouped (for rates such as CTR, which `price` would round to a whole number). */
export const formatRate = (v: unknown): string =>
  toNumber(v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Legacy `startCase` for column heads made from keys (`operating_system` → `Operating System`). */
export function startCase(key: string): string {
  return key
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z\d]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Sum of a column over rows (legacy footer: numbers summed, text ignored). */
export const sumOf = (rows: readonly Readonly<Record<string, unknown>>[], key: string): number =>
  rows.reduce((total, row) => total + toNumber(row[key]), 0);
