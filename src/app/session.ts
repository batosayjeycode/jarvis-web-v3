// Composition root for the session: wires platform/auth + platform/http to the router and the
// query cache, and exposes the state to the app through a Pinia store.

import { defineStore } from 'pinia';
import { computed, reactive, ref } from 'vue';
import type { QueryClient } from '@tanstack/vue-query';
import type { LocationQuery, RouteLocationNormalized, RouteMeta, Router } from 'vue-router';
import {
  createAuthService,
  createAuthStorage,
  createInitialSessionState,
  isSessionStorageKey,
  permittedCountries,
  type AuthStorage,
  type AuthService,
  type CurrentRoute,
} from '@/platform/auth';
import { createHttpClient, type HttpClient } from '@/platform/http';
import type { AppConfig } from '@/platform/config';
import type { LoadingStrategy } from '@/platform/data';
import { countryLabel, countrySwitchQuery, syncCountry } from '@/platform/country';
import { createToastService } from '@/ui/primitives';
import { MENU_DEFINITION, buildShortcuts, buildSidebar } from '@/features/navigation';

const VISIT_WINDOW_MS = 100;

export interface SessionInit {
  config: AppConfig;
  router: Router;
  queryClient: QueryClient;
  fetch?: typeof fetch;
}

export const useSessionStore = defineStore('session', () => {
  const state = reactive(createInitialSessionState());
  /** Timeout / Try-again dialog (spec 07); rendered by the shell (P1-SHELL-06). */
  const timeoutDialog = reactive<{ open: boolean; action: string | undefined }>({ open: false, action: undefined });
  /** Legacy vue-toasted types error and show (success); 2 s like legacy. */
  const toastService = createToastService({ duration: 2000 });
  /** "Try again" from the timeout dialog: pages re-run the named action (legacy `on-retry-action`). */
  const retrySignal = ref<{ action: string | undefined; seq: number }>({ action: undefined, seq: 0 });
  /** A navigation is in flight (between its beforeEach and afterEach). */
  const navigating = ref(false);

  const countries = computed(() =>
    (state.session?.country_code ?? []).map((c) => ({ code: c.code, name: c.name ?? countryLabel(c.code) })),
  );
  const sidebar = computed(() =>
    state.session ? buildSidebar(MENU_DEFINITION, state.session, state.activeCountry) : [],
  );
  const shortcuts = computed(() => buildShortcuts(sidebar.value));

  let service: AuthService | undefined;
  let http: HttpClient | undefined;
  let booting: Promise<void> = Promise.resolve();
  /** The route being entered while the first navigation waits for the session. */
  let pendingRoute: RouteLocationNormalized | undefined;
  let appRouter: Router | undefined;
  let appQueryClient: QueryClient | undefined;
  let authStorage: AuthStorage | undefined;
  let lastVisit = Number.NEGATIVE_INFINITY;

  const toastError = (message: string): void => {
    toastService.show('error', message);
  };
  const toastSuccess = (message: string): void => {
    toastService.show('success', message);
  };

  let strategy: LoadingStrategy | null = null;

  function init({
    config,
    router,
    queryClient,
    fetch: fetchFn = globalThis.fetch.bind(globalThis),
  }: SessionInit): void {
    appRouter = router;
    strategy = config.loadingStrategy;
    appQueryClient = queryClient;
    const storage = createAuthStorage({ onCorruptValue: toastError });
    authStorage = storage;
    const toCurrentRoute = (r: { path: string; query: LocationQuery; meta: RouteMeta }): CurrentRoute => ({
      path: r.path,
      query: r.query,
      permission: r.meta.permission ?? null,
    });
    const currentRoute = (): CurrentRoute => {
      if (pendingRoute) return toCurrentRoute(pendingRoute);
      const current = router.currentRoute.value;
      return toCurrentRoute(
        current.matched.length ? current : router.resolve(window.location.pathname + window.location.search),
      );
    };

    http = createHttpClient({
      baseURL: config.VITE_API_BASE_URL,
      getContext: () => ({
        token: state.user?.token ?? null,
        activeCountry: state.activeCountry,
        href: window.location.href,
      }),
      onUnauthorized: () => service?.handleUnauthorized(),
      onTimeoutDialog: (s) => Object.assign(timeoutDialog, s),
      toastError,
    });
    service = createAuthService(state, {
      http,
      storage,
      ssoBrokerUrl: config.VITE_SSO_BROKER_URL,
      fetch: fetchFn,
      currentRoute,
      navigate: (to, mode) => {
        void router[mode](to);
      },
      toastError,
      purgeCaches: () => {
        queryClient.clear();
      },
    });

    // Logging out (or switching user) in another tab or in the legacy app on this origin.
    window.addEventListener('storage', (event) => {
      if (state.loggedin && isSessionStorageKey(event.key) && !storage.getUser()) {
        service?.logout();
      }
    });
  }

  const requireService = (): AuthService => {
    if (!service) throw new Error('useSessionStore().init() must run before use');
    return service;
  };

  function requestRetry(): void {
    retrySignal.value = { action: timeoutDialog.action, seq: retrySignal.value.seq + 1 };
    timeoutDialog.open = false;
  }

  /** Explicit switch: storage, cache purge (instead of legacy's full reload), reduced query. */
  async function switchCountry(code: string): Promise<void> {
    if (!appRouter) return;
    state.activeCountry = code;
    authStorage?.setCountry(code);
    appQueryClient?.clear();
    const route = appRouter.currentRoute.value;
    await appRouter.push({ path: route.path, query: countrySwitchQuery(code, route.query) });
  }

  /** After each navigation (legacy syncCountryCode): keep URL and active country aligned. */
  function syncCountryWithRoute(route: { query: LocationQuery }): void {
    if (!appRouter || !state.session) return;
    const result = syncCountry(route.query, state.activeCountry, permittedCountries(state.session));
    if (result.kind === 'adopt') {
      state.activeCountry = result.country;
      authStorage?.setCountry(result.country);
    } else if (result.kind === 'rewrite') {
      void appRouter.replace({ query: result.query as LocationQuery });
    }
  }

  return {
    state,
    timeoutDialog,
    toasts: toastService.toasts,
    retrySignal,
    navigating,
    countries,
    sidebar,
    shortcuts,
    dismissToast: toastService.dismiss,
    requestRetry,
    switchCountry,
    syncCountryWithRoute,
    init,
    toastError,
    toastSuccess,
    /** The central data loading strategy (ADR-015), resolved from the start-up config. */
    loadingStrategy: (): LoadingStrategy => {
      if (!strategy) throw new Error('session not initialised');
      return strategy;
    },
    http: (): HttpClient => {
      if (!http) throw new Error('session not initialised');
      return http;
    },
    boot: (): Promise<void> => (booting = requireService().bootstrap()),
    ready: (): Promise<void> => booting,
    login: (username: string, password: string): Promise<boolean> => requireService().login(username, password),
    logout: (): void => {
      requireService().logout();
    },
    navigationStarted: (): void => {
      navigating.value = true;
    },
    /** A cancelled navigation was superseded by one still in flight, so the flag stays set. */
    navigationEnded: (cancelled: boolean): void => {
      if (!cancelled) navigating.value = false;
    },
    setPendingRoute: (route: RouteLocationNormalized | undefined): void => {
      pendingRoute = route;
    },
    /** After each navigation (legacy afterEach, 100 ms leading debounce): password check + visit log. */
    onNavigated: (now = Date.now()): void => {
      if (now - lastVisit < VISIT_WINDOW_MS) return;
      lastVisit = now;
      void requireService().checkForceChangePassword(now);
      if (state.user) http?.post('/user-logs/visit', {}).catch(() => undefined);
    },
  };
});

export type SessionStore = ReturnType<typeof useSessionStore>;
