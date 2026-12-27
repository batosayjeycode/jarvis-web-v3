import fixture from '../../fixtures/legacy/auth.session.json';
import routeTable from '@/app/router/route-table.generated.json';
import { decode } from '../../fixtures/decode';
import { sessionNamed } from '../../fixtures/sessions';
import { memoryStorage } from '../../fixtures/memory-storage';
import type { AxiosInstance } from 'axios';
import {
  createAuthService,
  createAuthStorage,
  createInitialSessionState,
  type CurrentRoute,
  type SessionState,
} from '@/platform/auth';
import type { PermissionPair } from '@/platform/rbac';

const USER = { id: 7, email: 'user@example.test', name: 'Fixture User', role_id: 3 };
type Reply = { status: number; data: unknown } | { error: unknown };

function harness(
  opts: { storage?: Record<string, string>; route?: CurrentRoute; replies?: Record<string, Reply> } = {},
) {
  const mem = memoryStorage(opts.storage);
  const storage = createAuthStorage({ storage: mem });
  const calls: { method: string; url: string; data?: unknown }[] = [];
  const reply = (method: string, url: string, data?: unknown) => {
    calls.push(data === undefined ? { method, url } : { method, url, data });
    const r = opts.replies?.[`${method} ${url}`] ?? { status: 200, data: {} };
    return 'error' in r ? Promise.reject(r.error as Error) : Promise.resolve(r);
  };
  const http = {
    get: (url: string) => reply('get', url),
    post: (url: string, data: unknown) => reply('post', url, data),
  } as unknown as AxiosInstance;
  const fetchCalls: { url: string; init: RequestInit }[] = [];
  const navigations: { to: string; mode: string }[] = [];
  const toasts: string[] = [];
  const purge = vi.fn();
  const state: SessionState = createInitialSessionState();
  const service = createAuthService(state, {
    http,
    storage,
    ssoBrokerUrl: 'https://sso-broker.jarvis.test/attach',
    fetch: (url, init) => {
      fetchCalls.push({ url, init });
      return Promise.resolve();
    },
    currentRoute: () => opts.route ?? { path: '/', query: {} },
    navigate: (to, mode) => void navigations.push({ to, mode }),
    toastError: (m) => void toasts.push(m),
    purgeCaches: purge,
  });
  return { service, state, mem, calls, fetchCalls, navigations, toasts, purge };
}

const loginCase = (name: string) => {
  const c = fixture.login.find((x) => x.case === name);
  if (!c) throw new Error(name);
  return c;
};

describe('login matches legacy (auth.session.json → login)', () => {
  it.each([
    ['success', false],
    ['forcePasswordChange', true],
  ] as const)('%s', async (name, force) => {
    const h = harness({
      replies: {
        'post /auth/login': {
          status: 200,
          data: { success: true, token: 'fixture-token', data: { ...USER, is_force_to_update_password: force } },
        },
      },
    });
    await h.service.login('user@example.test', 'fixture-password');
    const c = loginCase(name);
    expect(h.calls[0]).toEqual({
      method: 'post',
      url: '/auth/login',
      data: { username: 'user@example.test', password: 'fixture-password' },
    });
    expect(h.mem.snapshot()['USER']).toBe(c.storage.USER);
    expect(h.mem.snapshot()['IS_FORCE_PASSWORD_CHANGE']).toBe(c.storage.IS_FORCE_PASSWORD_CHANGE);
    expect(h.state.isChangePassword).toBe(c.finalState.isChangePassword);
    expect(h.state.loggedin).toBe(true);
    expect(h.fetchCalls).toHaveLength(1); // SSO attach ran
  });

  it.each([
    ['successFalse', { status: 200, data: { success: false } }],
    ['http401', { error: { response: { status: 401, data: { data: { statusCode: 401 } } } } }],
    ['http500', { error: { response: { status: 500, data: {} } } }],
  ] as const)('%s', async (name, reply) => {
    const h = harness({ replies: { 'post /auth/login': reply } });
    expect(await h.service.login('user@example.test', 'fixture-password')).toBe(false);
    const c = loginCase(name);
    expect(h.mem.snapshot()).toEqual(c.storage);
    expect(h.state.loggedin).toBe(c.finalState.loggedin);
    expect(h.toasts.map((message) => ({ event: 'toast.error', message }))).toEqual(
      c.events.filter((e) => e.event === 'toast.error'),
    );
  });

  it('empty credentials: toast, no request', async () => {
    const h = harness();
    expect(await h.service.login('', 'x')).toBe(false);
    expect(h.calls).toEqual([]);
    expect(h.toasts).toEqual(['Email / Username or Password is empty']);
  });
});

describe('boot (SSO attach) matches legacy (→ sso)', () => {
  it('no stored user: login screen, no fetch', async () => {
    const h = harness();
    await h.service.bootstrap();
    const c = fixture.sso.find((x) => x.case === 'noStoredUser');
    expect(h.fetchCalls).toEqual(c?.fetchCalls);
    expect(h.state.meLoading).toBe(c?.finalState.meLoading);
    expect(h.state.loggedin).toBe(false);
  });

  it('stored user: no-cors credentialed attach, then me', async () => {
    const h = harness({ storage: { USER: JSON.stringify({ ...USER, token: 't' }) } });
    await h.service.bootstrap();
    const c = fixture.sso.find((x) => x.case === 'storedUser');
    expect(h.fetchCalls).toEqual(c?.fetchCalls);
    expect(h.calls.map((x) => x.url)).toContain('/auth/me');
  });
});

type MeCase = {
  case: string;
  input?: {
    permitted: string[] | null;
    fallbackPermitted?: string[];
    query: Record<string, string>;
    stored: string | null;
    path: string;
  };
  resolvedCountry?: string;
  storedCountryAfter?: string;
  redirects?: { event: string; to: string }[];
  loggedin: boolean;
};

const ME_SESSION: Record<string, string> = { 'route permission denied → 404': 'no-permission' };

describe('me matches legacy (→ me): country resolution, user merge, post-login redirect', () => {
  const cases = decode(fixture.me) as MeCase[];
  it.each(cases.filter((c) => c.input).map((c) => [c.case, c] as const))('%s', async (name, c) => {
    const input = c.input as NonNullable<MeCase['input']>;
    const base = sessionNamed(ME_SESSION[name] ?? 'admin');
    const session =
      input.permitted === null
        ? {
            role_permission: {
              ...base.role_permission,
              'country-permission.country-code': (input.fallbackPermitted ?? []).map((code) => ({ code })),
            },
          }
        : { ...base, country_code: input.permitted.map((code) => ({ code })) };
    const permission = (routeTable.routes.find((r) => r.path === input.path)?.permission ?? null) as
      PermissionPair[] | null;
    const h = harness({
      storage: input.stored ? { country_code: input.stored } : {},
      route: { path: input.path, query: input.query, permission },
      replies: { 'get /auth/me': { status: 200, data: { data: { user: { ...USER }, session } } } },
    });
    h.state.user = { ...USER, token: 't' };
    await h.service.me();
    expect(h.state.activeCountry).toBe(c.resolvedCountry);
    expect(h.mem.snapshot()['country_code']).toBe(c.storedCountryAfter);
    expect(h.navigations.map((n) => ({ event: `router.${n.mode}`, to: n.to }))).toEqual(c.redirects);
    expect(h.state.loggedin).toBe(c.loggedin);
    expect(h.state.user).not.toHaveProperty('role_id');
    expect(JSON.parse(h.mem.snapshot()['USER'] ?? '{}')).not.toHaveProperty('role_id');
  });

  it('response without session → logged out', async () => {
    const c = cases.find((x) => x.case === 'response without session → logged out');
    const h = harness({ replies: { 'get /auth/me': { status: 200, data: { data: { user: USER } } } } });
    h.state.loggedin = true;
    await h.service.me();
    expect(h.state.loggedin).toBe(c?.loggedin);
    expect(h.state.meLoading).toBe(false);
  });
});

describe('forced password change matches legacy (→ forcePasswordChange)', () => {
  const scenarios: Record<
    string,
    { storage: Record<string, string>; expired: boolean; path?: string; noUser?: boolean }
  > = {
    'stored flag "true"': { storage: { IS_FORCE_PASSWORD_CHANGE: 'true' }, expired: false },
    'stored flag "false", API says expired': { storage: { IS_FORCE_PASSWORD_CHANGE: 'false' }, expired: true },
    'stored flag "false", API says not expired': { storage: { IS_FORCE_PASSWORD_CHANGE: 'false' }, expired: false },
    'already on /change-password': {
      storage: { IS_FORCE_PASSWORD_CHANGE: 'true' },
      path: '/change-password',
      expired: true,
    },
    'no user data, no flag': { storage: {}, expired: true, noUser: true },
  };
  it.each(fixture.forcePasswordChange.map((c) => [c.case, c] as const))('%s', async (name, c) => {
    const s = scenarios[name];
    if (!s) throw new Error(name);
    const h = harness({
      storage: s.storage,
      route: { path: s.path ?? '/', query: {} },
      replies: { 'get /users/password-expirations': { status: 200, data: { data: s.expired } } },
    });
    if (!s.noUser) h.state.user = { ...USER, token: 't' };
    await h.service.checkForceChangePassword(0);
    const events = [
      ...h.calls.map((x) => ({ event: 'http', method: x.method, url: `https://api.jarvis.test${x.url}` })),
      ...(h.state.isChangePassword ? [{ event: 'auth.commit', type: 'isChangePassword', payload: true }] : []),
      ...h.navigations.map((n) => ({ event: `router.${n.mode}`, to: n.to })),
    ];
    expect(events).toEqual(c.events);
  });

  it('collapses calls within 300 ms (leading edge)', async () => {
    const h = harness({ storage: { IS_FORCE_PASSWORD_CHANGE: 'false' } });
    h.state.user = { ...USER, token: 't' };
    await h.service.checkForceChangePassword(1000);
    await h.service.checkForceChangePassword(1200);
    await h.service.checkForceChangePassword(1301);
    expect(h.calls).toHaveLength(2);
  });
});

describe('logout and 401', () => {
  it('resets state, removes the session keys, purges caches and goes to /', () => {
    const h = harness({
      storage: { USER: '{}', IS_FORCE_PASSWORD_CHANGE: 'false', country_code: 'vn', unrelated: 'x' },
    });
    Object.assign(h.state, { loggedin: true, user: USER, activeCountry: 'vn' });
    h.service.logout();
    expect({
      loggedin: h.state.loggedin,
      isChangePassword: h.state.isChangePassword,
      activeCountry: h.state.activeCountry,
      userData: h.state.user,
    }).toEqual({
      loggedin: fixture.logout.state.loggedin,
      isChangePassword: fixture.logout.state.isChangePassword,
      activeCountry: fixture.logout.state.activeCountry,
      userData: fixture.logout.state.userData,
    });
    // Intentional difference (D-05): legacy clear()s the whole origin; v3 keeps unrelated keys.
    expect(h.mem.snapshot()).toEqual({ unrelated: 'x' });
    expect(h.navigations).toEqual([{ to: '/', mode: 'push' }]);
    expect(h.purge).toHaveBeenCalledOnce();
  });

  it('401 flips loggedin, keeps storage (legacy), and purges caches (v3 addition)', () => {
    const h = harness({ storage: { USER: '{"token":"t"}' } });
    h.state.loggedin = true;
    h.service.handleUnauthorized();
    expect(h.state.loggedin).toBe(false);
    expect(h.mem.snapshot()).toEqual({ USER: '{"token":"t"}' });
    expect(h.purge).toHaveBeenCalledOnce();
  });
});
