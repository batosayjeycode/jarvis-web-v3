// The legacy request/response interceptor contract as pure functions (spec 03, fixture
// http.interceptor.json). client.ts wires them into axios; keeping them pure makes every rule
// testable without a network.

export const MAX_TIMEOUT = 10 * 60 * 1000;
export const MAX_TIMEOUT_CSV = 7 * 60 * 1000;
/** Query parameter a caller adds to a URL to offer "Try again" with that action (spec 07). */
export const QUERY_RETRY_ACTION = 'has-retry-action-error';

export interface RequestContext {
  /** USER.token, or null before login. */
  token: string | null;
  /** The active country; null before `me` resolves it (legacy sends `country_code: null` then). */
  activeCountry: string | null;
  /** window.location.href, sent as `url_track` on POST. */
  href: string;
}

export interface RequestShape {
  method?: string | undefined;
  url?: string | undefined;
  params?: Record<string, unknown> | undefined;
  data?: unknown;
  headers?: Record<string, unknown> | undefined;
  timeout?: number | undefined;
  /** Not tied to the current route: survives navigation (legacy `skipCancellation`). */
  skipCancellation?: boolean | undefined;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === null || proto === Object.prototype;
};

const isS3 = (url: string): boolean => url.includes('amazonaws.com');
const isExportUrl = (url: string): boolean => url.includes('&is_export_csv=1') || url.includes('&is_export_excel=1');

/**
 * Rules 1–5 of spec 03 §2, in legacy order. Returns a new config; the input is not mutated.
 * - POST with a truthy body gets `url_track` (PUT/PATCH do not).
 * - Bearer token, except on S3 URLs (unless an export URL).
 * - `params.country_code` (overwriting a caller's) unless the URL already has `country_code=` or is S3.
 * - Same condition: fill-only `country_code` in POST/PUT/PATCH plain-object bodies.
 * - Default timeout: CSV export URLs (`&is_export_csv=1`) 7 min, everything else 10 min.
 */
export function applyRequestRules<T extends RequestShape>(config: T, ctx: RequestContext): T {
  const url = config.url ?? '';
  const method = (config.method ?? 'get').toLowerCase();
  const out: T = { ...config, headers: { ...config.headers } };

  if (method === 'post' && isTruthy(out.data)) {
    out.data = { ...(out.data as object), url_track: ctx.href };
  }
  if (ctx.token && (!isS3(url) || isExportUrl(url))) {
    (out.headers as Record<string, unknown>)['Authorization'] = `Bearer ${ctx.token}`;
  }
  if (!url.includes('country_code=') && !isS3(url)) {
    out.params = { ...out.params, country_code: ctx.activeCountry };
    if (
      ['post', 'put', 'patch'].includes(method) &&
      isPlainObject(out.data) &&
      out.data['country_code'] === undefined
    ) {
      out.data = { ...out.data, country_code: ctx.activeCountry };
    }
  }
  if (!out.timeout) out.timeout = url.includes('&is_export_csv=1') ? MAX_TIMEOUT_CSV : MAX_TIMEOUT;
  return out;
}

function isTruthy(value: unknown): boolean {
  return Boolean(value);
}

/** GET requests tied to the current route, aborted when the user navigates away (spec 03 §5). */
export const isRouteBound = (config: RequestShape): boolean =>
  (config.method ?? 'get').toLowerCase() === 'get' && !config.skipCancellation && !isS3(config.url ?? '');

/** Legacy `getJsonFromUrl(url)[QUERY_RETRY_ACTION]` (query before any '#'). */
export function retryActionOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const q = url.indexOf('?');
  if (q === -1) return undefined;
  const hash = url.indexOf('#', q);
  const query = url.substring(q + 1, hash === -1 ? url.length : hash);
  for (const part of query.split('&')) {
    const [key, ...rest] = part.split('=');
    if (key === QUERY_RETRY_ACTION) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

export interface ErrorShape {
  message?: unknown;
  response?: { status?: number; config?: { url?: string }; data?: unknown } | undefined;
}

export interface ErrorOutcome {
  /** 401: the session is no longer valid. */
  unauthorized: boolean;
  /**
   * Timeout dialog state, or null when legacy leaves it untouched. `open` only when the URL
   * carries a retry action (so client timeouts, which have no response, never open it: D-06).
   */
  timeoutDialog: { open: boolean; action: string | undefined } | null;
  /** Error toast text, or null. */
  toast: string | null;
  /** "Please check your internet connection." toast. */
  offline: boolean;
}

const messageAt = (data: unknown, path: readonly string[]): string => {
  let cur: unknown = data;
  for (const k of path) cur = cur !== null && typeof cur === 'object' ? (cur as Record<string, unknown>)[k] : undefined;
  return typeof cur === 'string' ? cur : '';
};

/** Spec 03 §4. `appOnline` is the app's own online flag (legacy `store.state.online`). */
export function classifyError(error: ErrorShape, env: { navigatorOnline: boolean; appOnline: boolean }): ErrorOutcome {
  const action = retryActionOf(error.response?.config?.url);
  const message = typeof error.message === 'string' ? error.message : '';
  const outcome: ErrorOutcome = { unauthorized: false, timeoutDialog: null, toast: null, offline: false };

  if (message.includes('Network Error') && !env.navigatorOnline && env.appOnline) outcome.offline = true;

  const status = error.response?.status;
  if (error.response) {
    if (status === 401) outcome.unauthorized = true;
    else if (status !== undefined && status >= 408) outcome.timeoutDialog = { open: Boolean(action), action };
  } else if (['Network Error', 'timeout'].some((phrase) => message.includes(phrase))) {
    outcome.timeoutDialog = { open: Boolean(action), action };
  }

  const serverMessage =
    messageAt(error.response?.data, ['message']) || messageAt(error.response?.data, ['data', 'message']);
  if (serverMessage && !serverMessage.includes('Import has failed.')) outcome.toast = serverMessage;
  return outcome;
}
