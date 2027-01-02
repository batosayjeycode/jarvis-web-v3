// Boots the real app (router, guards, session, query client, App.vue) with a fake HTTP adapter.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { VueQueryPlugin, type QueryClient } from '@tanstack/vue-query';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import App from '@/app/App.vue';
import { buildRoutes } from '@/app/router/routes';
import { installGuards } from '@/app/router/guards';
import { useSessionStore, type SessionStore } from '@/app/session';
import { createAppQueryClient } from '@/platform/query/client';
import type { LoadingStrategy } from '@/platform/data';

const config = {
  VITE_API_BASE_URL: 'https://api.jarvis.test',
  VITE_SSO_BROKER_URL: 'https://sso-broker.jarvis.test/attach',
  VITE_API_MODE: 'real' as const,
  VITE_LEGACY_APP_URL: 'https://legacy.jarvis.test',
  VITE_SOCO_PUBLIC_API_URL: '',
  loadingStrategy: { chunkSize: 10_000 } as LoadingStrategy,
};

export interface StartOptions {
  storedUser?: object;
  meSession?: object;
  /** Extra user fields in the /auth/me answer (profile name, role, address...). */
  meUser?: object;
  forceChange?: boolean;
  /** Other localStorage entries present at start, e.g. UI preferences. */
  storage?: Record<string, string>;
  /** Response body for any other request; `undefined` falls back to `{ data: false }`. */
  respond?: (c: InternalAxiosRequestConfig) => unknown;
  /** Reject a request with this HTTP status (and optional body) instead of answering it. */
  fail?: (c: InternalAxiosRequestConfig) => number | { status: number; data: unknown } | undefined;
  /** ADR-015 strategy (default: chunks of 10,000, DATA_CHUNK_SIZE unset). */
  loadingStrategy?: LoadingStrategy;
}

export interface StartedApp {
  wrapper: VueWrapper;
  router: Router;
  session: SessionStore;
  fetchCalls: string[];
  requests: InternalAxiosRequestConfig[];
  queryClient: QueryClient;
}

export async function start(path: string, opts: StartOptions = {}): Promise<StartedApp> {
  localStorage.clear();
  if (opts.storedUser) localStorage.setItem('USER', JSON.stringify(opts.storedUser));
  if (opts.forceChange) localStorage.setItem('IS_FORCE_PASSWORD_CHANGE', 'true');
  for (const [k, v] of Object.entries(opts.storage ?? {})) localStorage.setItem(k, v);
  const requests: InternalAxiosRequestConfig[] = [];
  const pinia = createPinia();
  const queryClient = createAppQueryClient();
  // Like main.ts: the router starts from the current location when the app installs it.
  const history = createMemoryHistory();
  history.replace(path);
  const router = createRouter({ history, routes: buildRoutes() });
  const session = useSessionStore(pinia);
  const fetchCalls: string[] = [];
  session.init({
    config: { ...config, ...(opts.loadingStrategy ? { loadingStrategy: opts.loadingStrategy } : {}) },
    router,
    queryClient,
    fetch: (url) => {
      fetchCalls.push(url instanceof Request ? url.url : url.toString());
      return Promise.resolve(new Response());
    },
  });
  const adapter: AxiosAdapter = (c) => {
    requests.push(c);
    const failure = opts.fail?.(c);
    const status = typeof failure === 'object' ? failure.status : failure;
    if (status) {
      const error = Object.assign(new Error(`Request failed with status code ${status}`), {
        isAxiosError: true,
        config: c,
        response: {
          status,
          statusText: 'Error',
          headers: {},
          config: c,
          data: typeof failure === 'object' ? failure.data : { message: 'Server error' },
        },
      });
      return Promise.reject(error);
    }
    // `respond` may return a promise, to hold a request pending (e.g. to see a loading state).
    const body: unknown =
      c.url === '/auth/me'
        ? { data: { user: { id: 1, email: 'u@example.test', ...opts.meUser }, session: opts.meSession } }
        : opts.respond?.(c);
    return Promise.resolve(body).then((data) => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config: c,
      data: data ?? { data: false },
    }));
  };
  session.http().defaults.adapter = adapter;
  installGuards(router, session);
  void session.boot();
  const wrapper = mount(App, { global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] } });
  await router.isReady();
  await flushPromises();
  return { wrapper, router, session, fetchCalls, requests, queryClient };
}
