// Waiting for a background export's file (legacy generateDownloadCsvAction checked the S3 link with a full
// GET every 5 s, forever). Here: a 1-byte ranged request, backing off 3 → 5 → 10 → 15 s, and a deadline at
// 15 minutes or the link's own expiry, whichever comes first. The caller pauses while the tab is hidden.

export const POLL_DELAYS_MS = [3000, 5000, 10_000, 15_000] as const;
export const MAX_WAIT_MS = 15 * 60_000;

export const pollDelay = (attempt: number): number =>
  POLL_DELAYS_MS[Math.min(Math.max(attempt, 0), POLL_DELAYS_MS.length - 1)] ?? 15_000;

/** When a pre-signed S3 link stops working (SigV4 `X-Amz-Date` + `X-Amz-Expires`, or SigV2 `Expires`). */
export function linkExpiry(url: string): number | null {
  let query: URLSearchParams;
  try {
    query = new URL(url).searchParams;
  } catch {
    return null;
  }
  const date = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(query.get('X-Amz-Date') ?? '');
  const seconds = Number(query.get('X-Amz-Expires'));
  if (date && Number.isFinite(seconds) && seconds > 0) {
    const [, y, mo, d, h, mi, s] = date.map(Number) as [number, number, number, number, number, number, number];
    return Date.UTC(y, mo - 1, d, h, mi, s) + seconds * 1000;
  }
  const v2 = Number(query.get('Expires'));
  return Number.isFinite(v2) && v2 > 0 ? v2 * 1000 : null;
}

export const waitDeadline = (url: string, startedAt: number): number =>
  Math.min(startedAt + MAX_WAIT_MS, linkExpiry(url) ?? Number.POSITIVE_INFINITY);

export type ProbeResult = { ready: false } | { ready: true; blob: Blob | null };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Is the file there yet? 206/200 = ready (a 200 means the server ignored the range, so the body is the whole
 * file and is returned to save without a second download). 403/404 (S3's "no such key") and other statuses =
 * not yet. If the ranged request is blocked (CORS), falls back to the legacy full GET.
 */
export async function probeFile(url: string, fetchFn: FetchLike = fetch): Promise<ProbeResult> {
  const base: RequestInit = { cache: 'no-store', credentials: 'omit' };
  let response: Response;
  try {
    response = await fetchFn(url, { ...base, headers: { Range: 'bytes=0-0' } });
  } catch {
    response = await fetchFn(url, base);
    return response.ok ? { ready: true, blob: await response.blob() } : { ready: false };
  }
  if (response.status === 206) return { ready: true, blob: null };
  if (response.ok) return { ready: true, blob: await response.blob() };
  return { ready: false };
}

export async function fetchFile(url: string, fetchFn: FetchLike = fetch): Promise<Blob> {
  const response = await fetchFn(url, { cache: 'no-store', credentials: 'omit' });
  if (!response.ok) throw new Error(`The file could not be downloaded (${String(response.status)}).`);
  return response.blob();
}

/** The format a background file has, from its link (legacy: `.xlsx` in the URL → Excel). */
export const formatOfLink = (url: string): 'csv' | 'xlsx' => (url.split('?')[0]?.endsWith('.xlsx') ? 'xlsx' : 'csv');
