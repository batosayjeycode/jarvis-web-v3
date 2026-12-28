// Formula-injection guard for files built in the browser (P4-EXP-01, plan §XSS & Export Sanitization).
// A spreadsheet treats a cell starting with = + - @ tab or CR as a formula; a leading ' makes it text.
// Real numbers, and strings that are entirely a number or a formatted amount, are left alone, so
// negatives such as -12.5 or -Rp 1.000,00 stay values.

export type Cell = string | number | boolean | null | undefined;

const DANGEROUS_START = /^[=+\-@\t\r]/;
// -12  -12.5  -1,234.56  -1.234,56  +3  -Rp 1.000  -$12  -12%  (spaces allowed between the parts)
const NUMBER_LIKE = /^[+-]?\s*(?:[A-Za-z]{1,3}\s?|[$€£¥₫])?\s*\d[\d.,\s]*%?$/;

export function sanitizeCell<T extends Cell>(value: T): T | string {
  if (typeof value !== 'string' || !DANGEROUS_START.test(value)) return value;
  if (NUMBER_LIKE.test(value.trim())) return value;
  return `'${value}`;
}

export const sanitizeRows = (rows: readonly (readonly Cell[])[]): Cell[][] =>
  rows.map((row) => row.map((cell) => sanitizeCell(cell)));
