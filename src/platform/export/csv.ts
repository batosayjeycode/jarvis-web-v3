// Client-side CSV, byte-compatible with legacy (`util/table-export-csv.js` → Papa Parse 5.0.2 `unparse`,
// `util/save-file.js`), plus the formula-injection guard of P4-EXP-01 (`sanitize.ts`).

import { sanitizeRows, type Cell } from './sanitize';
import { exportFileName, saveBlob } from './save';

/** Papa 5.0.2 defaults: quote only when needed, double embedded quotes, rows joined by CRLF, no BOM. */
function cell(value: Cell): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  const needsQuotes =
    text.includes(',') ||
    text.includes('"') ||
    text.includes('\r') ||
    text.includes('\n') ||
    text.startsWith(' ') ||
    text.endsWith(' ') ||
    text.includes('\uFEFF');
  return needsQuotes ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The CSV text exactly as legacy Papa writes it (no sanitising: see `csvBlob`). */
export function toCsv(rows: readonly (readonly Cell[])[]): string {
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

/** The file to save: sanitised cells, legacy layout. */
export const csvBlob = (rows: readonly (readonly Cell[])[]): Blob =>
  new Blob([toCsv(sanitizeRows(rows))], { type: 'text/csv;charset=utf-8' });

/** Legacy file name: `<name>-<yyyy-MM-dd HH:mm:ss>.csv` in the device's local time. */
export const csvFileName = (name: string, now: Date = new Date()): string => exportFileName(name, 'csv', now);

/** Saves `rows` as a CSV download. */
export function downloadCsv(rows: readonly (readonly Cell[])[], name: string, now: Date = new Date()): void {
  saveBlob(csvBlob(rows), csvFileName(name, now));
}
