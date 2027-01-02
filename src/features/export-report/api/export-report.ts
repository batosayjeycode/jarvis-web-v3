// Export Report requests. The reports themselves go through the export dialog (platform/export server
// strategy: the report's endpoint with send_to_worker, the worker emails the file). Here: the CSV upload of
// Check User Review (legacy component/common-file-uploader): the SOCO public API signs an upload, the file is
// PUT straight to storage, and the report receives the file's storage key.

import { z } from 'zod';

/** Types the Check User Review file may have (legacy `allowed`). */
export const CSV_TYPES = ['text/csv', 'application/vnd.ms-excel'] as const;
/** Legacy limit: 150 MB. */
export const MAX_UPLOAD_BYTES = 150 * 1_000_000;

const signedSchema = z.object({ data: z.object({ url: z.string().min(1), signedUrl: z.string().min(1) }) });

/** `name-<random>.ext`: a unique storage name that keeps the file's extension (legacy adds 12 random chars). */
export function uniqueName(name: string, random: string): string {
  const trimmed = name.trim();
  const dot = trimmed.lastIndexOf('.');
  return dot > 0 ? `${trimmed.slice(0, dot)}-${random}${trimmed.slice(dot)}` : `${trimmed}-${random}`;
}

const randomPart = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');

export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UploadError';
  }
}

/** Why a file cannot be uploaded, or null. */
export function fileProblem(file: File): string | null {
  if (!(CSV_TYPES as readonly string[]).includes(file.type) && !file.name.toLowerCase().endsWith('.csv'))
    return 'Choose a .csv file.';
  if (file.size > MAX_UPLOAD_BYTES) return 'The file is larger than 150 MB.';
  return null;
}

/** Uploads the file; resolves with its storage key (the report's `filename`). */
export async function uploadCsv(apiBase: string, file: File, signal?: AbortSignal): Promise<string> {
  if (!apiBase) throw new UploadError('File upload is not set up in this Jarvis.');
  const problem = fileProblem(file);
  if (problem) throw new UploadError(problem);
  const contentType = file.type || 'text/csv';
  const query = new URLSearchParams({
    fileName: uniqueName(file.name, randomPart()),
    contentType,
    contentLength: String(file.size),
  });
  // Signing sends the session cookie, as legacy did; the upload itself goes to storage without it.
  const signing = await fetch(`${apiBase.replace(/\/+$/, '')}/pre-signed-url?${query.toString()}`, {
    credentials: 'include',
    ...(signal ? { signal } : {}),
  });
  if (!signing.ok) throw new UploadError('The upload could not be prepared. Please try again.');
  const signed = signedSchema.safeParse(await signing.json());
  if (!signed.success) throw new UploadError('The upload could not be prepared. Please try again.');
  const put = await fetch(signed.data.data.signedUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': contentType },
    ...(signal ? { signal } : {}),
  });
  if (!put.ok) throw new UploadError('The file could not be uploaded. Please try again.');
  return decodeURIComponent(new URL(signed.data.data.url).pathname.replace(/^\/+/, ''));
}
