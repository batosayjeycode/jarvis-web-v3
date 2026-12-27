// The one axios instance. Responses are NOT unwrapped: feature `api/` modules read
// `response.data` themselves and parse it with Zod, so error paths stay visible (spec 03 §3).
// No axios-level retries: TanStack Query owns retry policy (`retry: 0`, D-06).

import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { applyRequestRules, classifyError, type ErrorOutcome, type ErrorShape, type RequestContext } from './rules';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Survives navigation (legacy `skipCancellation`): mutations, export triggers, /auth/me. */
    skipCancellation?: boolean;
    /** Suppress the global error toast; the caller shows its own message. */
    silent?: boolean;
  }
}

export interface HttpClientDeps {
  baseURL?: string;
  /** Read on every request, so token and country changes apply immediately. */
  getContext: () => RequestContext;
  onUnauthorized: () => void;
  onTimeoutDialog: (state: NonNullable<ErrorOutcome['timeoutDialog']>) => void;
  toastError: (message: string) => void;
  isOnline?: () => { navigatorOnline: boolean; appOnline: boolean };
}

/** The app's HTTP client type, so other layers never import axios directly. */
export type HttpClient = AxiosInstance;

export const OFFLINE_MESSAGE = 'Please check your internet connection.';

export function createHttpClient(deps: HttpClientDeps): AxiosInstance {
  const client = axios.create({ ...(deps.baseURL ? { baseURL: deps.baseURL } : {}), withCredentials: true });

  client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const next = applyRequestRules(
      {
        method: config.method,
        url: config.url,
        params: config.params as Record<string, unknown> | undefined,
        data: config.data as unknown,
        headers: {},
        timeout: config.timeout,
        skipCancellation: config.skipCancellation,
      },
      deps.getContext(),
    );
    for (const [name, value] of Object.entries(next.headers)) config.headers.set(name, value as string);
    config.params = next.params;
    config.data = next.data;
    if (next.timeout !== undefined) config.timeout = next.timeout;
    return config;
  });

  client.interceptors.response.use(undefined, (error: unknown) => {
    if (axios.isCancel(error)) return Promise.reject(error instanceof Error ? error : new Error('canceled'));
    const shape = error as ErrorShape & { config?: { silent?: boolean } };
    const online = deps.isOnline?.() ?? { navigatorOnline: navigator.onLine, appOnline: true };
    const outcome = classifyError(shape, online);
    if (outcome.offline) deps.toastError(OFFLINE_MESSAGE);
    if (outcome.unauthorized) deps.onUnauthorized();
    if (outcome.timeoutDialog) deps.onTimeoutDialog(outcome.timeoutDialog);
    if (outcome.toast && !shape.config?.silent) deps.toastError(outcome.toast);
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  });

  return client;
}
