// Client-side Excel with write-excel-file (the library legacy util/table-export-excel.js uses), loaded only
// when someone exports to Excel. Every cell gets an explicit String or Number type, never a formula, and
// strings are sanitised like the CSV (P4-EXP-01).

import type { Row } from 'write-excel-file/browser';
import { sanitizeCell, type Cell } from './sanitize';

export interface XlsxOptions {
  /** Columns whose numeric strings are written as numbers (e.g. counts sent as "12"). */
  numericColumns?: readonly number[];
  sheetName?: string;
  /** Header rows at the top (bold); 1 by default. */
  headerRows?: number;
}

type XlsxCell = { value: string | number; type: StringConstructor | NumberConstructor; fontWeight?: 'bold' } | null;

const PLAIN_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

export function toXlsxRows(rows: readonly (readonly Cell[])[], options: XlsxOptions = {}): XlsxCell[][] {
  const numeric = new Set(options.numericColumns ?? []);
  const headerRows = options.headerRows ?? 1;
  return rows.map((row, r) =>
    row.map((value, c): XlsxCell => {
      if (value === null || value === undefined || value === '') return null;
      const bold = r < headerRows ? { fontWeight: 'bold' as const } : {};
      if (r >= headerRows && typeof value === 'number' && Number.isFinite(value)) {
        return { value, type: Number, ...bold };
      }
      if (r >= headerRows && numeric.has(c) && typeof value === 'string' && PLAIN_NUMBER.test(value.trim())) {
        return { value: Number(value), type: Number, ...bold };
      }
      return { value: String(sanitizeCell(typeof value === 'boolean' ? String(value) : value)), type: String, ...bold };
    }),
  );
}

export async function xlsxBlob(rows: readonly (readonly Cell[])[], options: XlsxOptions = {}): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const data = toXlsxRows(rows, options);
  const widths = (rows[0] ?? []).map((_, c) => ({
    width: Math.min(60, Math.max(10, ...rows.slice(0, 200).map((row) => String(row[c] ?? '').length + 2))),
  }));
  return writeExcelFile(data as Row[], {
    columns: widths,
    sheet: options.sheetName ?? 'Sheet1',
    stickyRowsCount: options.headerRows ?? 1,
  }).toBlob();
}
