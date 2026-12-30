// How a menu exports (the reusable contract). A page declares an ExportPlan; the export dialog
// (app/export) picks the strategy and runs it:
//   server  Backend background export (the DEFAULT, as legacy store/modal-download-csv): the backend
//           worker builds the file, emails it, and the app waits for it and downloads it.
//   client  Direct frontend export: the rows already loaded become a CSV or Excel file in the browser.
//           Only for menus whose legacy page exported in the browser (or have no worker).
//   auto    client when every row is loaded and the file stays within the browser limit, else server.

import type { Cell } from './sanitize';
import type { ExportFormat } from './save';
import type { ServerExportRequest } from './server';
import type { XlsxOptions } from './xlsx';

export type ExportStrategy = 'client' | 'server';

export interface ClientExportSource {
  /** Header row(s) first, then every row as shown (sorted, all pages). */
  rows: () => readonly (readonly Cell[])[] | Promise<readonly (readonly Cell[])[]>;
  /** Rows the file would hold (without headers). */
  rowCount: () => number;
  /** All rows are loaded locally (load-all). Defaults to true. */
  complete?: () => boolean;
  xlsx?: XlsxOptions;
  /** Per-format browser limits (rows); defaults in DEFAULT_CLIENT_MAX_ROWS. */
  maxRows?: Partial<Record<ExportFormat, number>>;
}

export interface ServerExportSource {
  request: (format: ExportFormat) => ServerExportRequest;
  /** Formats the backend worker writes; all of the plan's by default. */
  formats?: readonly ExportFormat[];
}

export interface ExportPlan {
  /** Default file name (the user can change it). */
  fileName: string;
  /** Permission re-checked right before exporting (never cached). */
  roleKey: string;
  /** Action re-checked on `roleKey`; `export-data` by default (some menus, e.g. Config Permission, have none). */
  action?: string;
  formats: readonly ExportFormat[];
  /** Defaults to `server` (legacy behaviour). */
  strategy?: ExportStrategy | 'auto';
  client?: ClientExportSource;
  server?: ServerExportSource;
}

/**
 * Browser limits: a CSV string of 100k rows × ~15 columns is ~15–25 MB and builds in well under a second;
 * write-excel-file holds the sheet XML and the zip in memory (3–5× the data), so Excel stops sooner.
 */
export const DEFAULT_CLIENT_MAX_ROWS: Readonly<Record<ExportFormat, number>> = { csv: 100_000, xlsx: 20_000 };

export const clientLimit = (plan: ExportPlan, format: ExportFormat): number =>
  plan.client?.maxRows?.[format] ?? DEFAULT_CLIENT_MAX_ROWS[format];

/** Can this file be built in the browser right now? */
export function clientFits(plan: ExportPlan, format: ExportFormat): boolean {
  const source = plan.client;
  if (!source) return false;
  return (source.complete?.() ?? true) && source.rowCount() <= clientLimit(plan, format);
}

export function chooseStrategy(plan: ExportPlan, format: ExportFormat): ExportStrategy {
  const strategy = plan.strategy ?? 'server';
  if (strategy === 'client') return 'client';
  if (strategy === 'server') return plan.server ? 'server' : 'client';
  if (clientFits(plan, format)) return 'client';
  const serverFormats = plan.server?.formats ?? plan.formats;
  return plan.server && serverFormats.includes(format) ? 'server' : 'client';
}
