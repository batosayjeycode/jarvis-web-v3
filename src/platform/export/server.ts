// Backend background export (legacy store/modal-download-csv onDownloadCsv). The page's own list endpoint is
// called with `is_export_csv=1` or `is_export_excel=1` (the flag `Authorize` reads to require the export
// permission) plus `send_to_worker`, `send_to_email` and `fname`. jarvis-api queues the job (RabbitMQ →
// workers/export-data-jarvis), logs `download_csv` and answers at once with the S3 link the worker will
// upload to; the worker also emails the file. Both are needed: without an email the backend silently runs
// the normal list query instead, so `startServerExport` refuses an empty email.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import type { ExportFormat } from './save';

export interface ServerExportRequest {
  /** The page's list endpoint, e.g. `/v2/wishlist`. */
  url: string;
  method?: 'get' | 'post';
  /** The applied filters, as the list request sends them (no paging). */
  params: Record<string, unknown>;
}

export interface ServerExportInput {
  format: ExportFormat;
  fileName: string;
  email: string;
}

/** The backend refused because the export is too large (`errorCode: 'max_limit'`). */
export class ExportLimitError extends Error {
  constructor(message: string) {
    super(message || 'This export is too large. Narrow the filters and try again.');
    this.name = 'ExportLimitError';
  }
}

const EMAIL = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[A-Za-z]{2,}$/;
export const isValidEmail = (email: string): boolean => EMAIL.test(email.trim());

const startedSchema = z.object({ data: z.object({ url: z.string().min(1) }) });

const errorMessage = (error: unknown): { code: string; message: string } => {
  const data = (error as { response?: { data?: Record<string, unknown> } }).response?.data ?? {};
  const inner = data.data as Record<string, unknown> | undefined;
  const pick = (v: unknown): string => (typeof v === 'string' ? v : '');
  return {
    code: pick(data.errorCode),
    message: pick(inner?.innerError) || pick(data.message) || pick(inner?.message),
  };
};

/** Queues the export; resolves with the link the file will appear at. */
export async function startServerExport(
  http: HttpClient,
  request: ServerExportRequest,
  input: ServerExportInput,
): Promise<{ url: string }> {
  if (!isValidEmail(input.email)) throw new Error('Enter a valid email address.');
  const flag = input.format === 'xlsx' ? 'is_export_excel' : 'is_export_csv';
  const worker = { fname: input.fileName.trim() || 'Export', send_to_worker: true, send_to_email: input.email.trim() };
  try {
    const response =
      request.method === 'post'
        ? await http.post<unknown>(
            request.url,
            { ...request.params, ...worker },
            {
              params: { [flag]: 1 },
              silent: true,
              skipCancellation: true,
            },
          )
        : await http.get<unknown>(request.url, {
            params: { ...request.params, [flag]: 1, ...worker },
            silent: true,
            skipCancellation: true,
          });
    const parsed = startedSchema.safeParse(response.data);
    if (!parsed.success) throw new Error('The server did not start the export. Please try again.');
    return { url: parsed.data.data.url };
  } catch (error) {
    const { code, message } = errorMessage(error);
    if (code === 'max_limit') throw new ExportLimitError(message);
    if (message) throw new Error(message);
    throw error instanceof Error ? error : new Error('The export could not be started.');
  }
}
