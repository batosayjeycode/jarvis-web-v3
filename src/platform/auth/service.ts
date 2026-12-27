// Login, boot (SSO attach → force-password check → me), logout — the legacy flow (spec 01 §2–6).
// Framework-free: the Pinia store passes its state in, tests pass a plain object.

import type { HttpClient } from '@/platform/http';
import { postLoginRedirect, type PermissionPair, type RouteQuery } from '@/platform/rbac';
import type { AuthStorage } from './storage';
import { mergeUser, permittedCountries, resolveActiveCountry, type Session, type User } from './session';

export interface SessionState {
  loggedin: boolean;
  meLoading: boolean;
  isChangePassword: boolean;
  user: User | null;
  session: Session | null;
  activeCountry: string | null;
}

export interface CurrentRoute {
  path: string;
  query: RouteQuery;
  permission?: readonly PermissionPair[] | null;
}

export interface AuthDeps {
  http: HttpClient;
  storage: AuthStorage;
  ssoBrokerUrl: string;
  fetch: (url: string, init: RequestInit) => Promise<unknown>;
  currentRoute: () => CurrentRoute;
  navigate: (to: string, mode: 'push' | 'replace') => void;
  toastError: (message: string) => void;
  /** Purges server-state caches (TanStack Query) on logout / 401 (P2-CACHE-04). */
  purgeCaches?: () => void;
}

export const LOGIN_MESSAGES = { empty: 'Email / Username or Password is empty', unauthorized: 'Unauthorized' } as const;
const FORCE_CHECK_WINDOW_MS = 300;

export const createInitialSessionState = (): SessionState => ({
  loggedin: false,
  meLoading: true,
  isChangePassword: false,
  user: null,
  session: null,
  activeCountry: null,
});

const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';

export interface AuthService {
  login: (username: string, password: string) => Promise<boolean>;
  bootstrap: () => Promise<void>;
  me: () => Promise<void>;
  checkForceChangePassword: (now?: number) => Promise<void>;
  logout: () => void;
  handleUnauthorized: () => void;
}

export function createAuthService(state: SessionState, deps: AuthDeps): AuthService {
  let lastForceCheck = Number.NEGATIVE_INFINITY;

  async function me(): Promise<void> {
    try {
      const response = await deps.http.get<unknown>('/auth/me', { skipCancellation: true });
      const data = isRecord(response.data) && isRecord(response.data['data']) ? response.data['data'] : null;
      if (response.status !== 200 || !data || !isRecord(data['user']) || !isRecord(data['session'])) {
        state.loggedin = false;
        return;
      }
      const session: Session = data['session'];
      const user = mergeUser(state.user, data['user']);
      state.loggedin = true;
      state.user = user;
      state.session = session;
      deps.storage.setUser(user);

      const route = deps.currentRoute();
      const urlCountry = typeof route.query['country_code'] === 'string' ? route.query['country_code'] : null;
      const country = resolveActiveCountry(permittedCountries(session), urlCountry, deps.storage.getCountry());
      state.activeCountry = country;
      deps.storage.setCountry(country);

      const redirect = postLoginRedirect(route, session);
      if (redirect) deps.navigate(redirect, 'replace');
    } catch {
      // Legacy: a failed `me` only ends the loading state.
    } finally {
      state.meLoading = false;
    }
  }

  /**
   * Leading-edge debounce (300 ms): boot and the first navigation both trigger it; one request.
   * Skipped on /change-password.
   */
  async function checkForceChangePassword(now = Date.now()): Promise<void> {
    if (now - lastForceCheck < FORCE_CHECK_WINDOW_MS) return;
    lastForceCheck = now;
    if (deps.currentRoute().path === '/change-password') return;
    try {
      let expired = false;
      const flag = deps.storage.getForcePasswordChange();
      if (flag && flag !== 'false') expired = true;
      else if (state.user) {
        const response = await deps.http.get<unknown>('/users/password-expirations');
        expired = isRecord(response.data) ? Boolean(response.data['data']) : false;
      }
      if (expired) {
        state.isChangePassword = true;
        deps.navigate('/change-password', 'push');
      }
    } catch {
      // Legacy logs and ignores.
    }
  }

  /** Boot: restore the stored user, attach the SSO cookie (no-cors, response unread), then `me`. */
  async function bootstrap(): Promise<void> {
    state.user ??= deps.storage.getUser();
    if (!state.user) {
      state.meLoading = false;
      return;
    }
    try {
      await deps.fetch(deps.ssoBrokerUrl, { mode: 'no-cors', credentials: 'include' });
    } catch {
      state.meLoading = false;
      return;
    }
    void checkForceChangePassword();
    await me();
  }

  async function login(username: string, password: string): Promise<boolean> {
    if (!username || !password) {
      deps.toastError(LOGIN_MESSAGES.empty);
      return false;
    }
    try {
      const response = await deps.http.post<unknown>('/auth/login', { username, password });
      const body = isRecord(response.data) ? response.data : null;
      const data = body && isRecord(body['data']) ? body['data'] : null;
      const token = body?.['token'];
      // HTTP 200 with success:false does nothing at all (legacy quirk, spec 01 §2.5).
      if (response.status !== 200 || !body?.['success'] || !data || typeof token !== 'string' || !token) return false;

      const user: User = { ...data, token };
      const forceChange = Boolean(data['is_force_to_update_password']);
      state.meLoading = true;
      state.user = user;
      state.isChangePassword = forceChange;
      deps.storage.setUser(user);
      deps.storage.setForcePasswordChange(forceChange);
      await bootstrap();
      state.loggedin = true;
      return true;
    } catch (error) {
      const statusCode = (error as { response?: { data?: { data?: { statusCode?: unknown } } } }).response?.data?.data
        ?.statusCode;
      if (statusCode === 401) deps.toastError(LOGIN_MESSAGES.unauthorized);
      return false;
    }
  }

  /** No server call (the token is not revoked: D-05 asks the backend team for an endpoint). */
  function logout(): void {
    Object.assign(state, { ...createInitialSessionState(), meLoading: state.meLoading });
    deps.storage.clearSession();
    deps.purgeCaches?.();
    deps.navigate('/', 'push');
  }

  /** HTTP 401: legacy only flips `loggedin` (storage kept). v3 also purges caches. */
  function handleUnauthorized(): void {
    state.loggedin = false;
    deps.purgeCaches?.();
  }

  return { login, bootstrap, me, checkForceChangePassword, logout, handleUnauthorized };
}
