import { flushPromises } from '@vue/test-utils';
import { start } from '../helpers/app-harness';
import { sessionNamed } from '../fixtures/sessions';

describe('app boot', () => {
  it('without a stored user: the login form, on the same URL, no SSO call', async () => {
    const { wrapper, router, fetchCalls } = await start('/all-sociolla/search-report?x=1');
    expect(wrapper.find('form').exists()).toBe(true);
    expect(router.currentRoute.value.fullPath).toBe('/all-sociolla/search-report?x=1');
    expect(fetchCalls).toEqual([]);
  });

  it('with a stored user and permission: SSO attach, me, and the page renders', async () => {
    const { wrapper, router, session, fetchCalls } = await start('/', {
      storedUser: { id: 1, token: 't' },
      meSession: { ...sessionNamed('admin'), country_code: [{ code: 'vn' }] },
    });
    expect(fetchCalls).toEqual(['https://sso-broker.jarvis.test/attach']);
    expect(session.state.loggedin).toBe(true);
    expect(session.state.activeCountry).toBe('vn');
    expect(router.currentRoute.value.name).toBe('home');
    expect(wrapper.find('.jv-home__title').text()).toMatch(/^Good (morning|afternoon|evening)/);
    expect(wrapper.find('form').exists()).toBe(false);
  });

  it('a route the session may not open goes to /404 (post-login check)', async () => {
    const { router } = await start('/general-config/user-role', {
      storedUser: { id: 1, token: 't' },
      meSession: { ...sessionNamed('no-permission'), country_code: [{ code: 'id' }] },
    });
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/404');
  });

  it('the guard blocks later navigation to a forbidden route (fail-closed)', async () => {
    const { router } = await start('/', {
      storedUser: { id: 1, token: 't' },
      meSession: { ...sessionNamed('read-only'), country_code: [{ code: 'id' }] },
    });
    // rbac.route-guards.json: read-only is allowed on /general-config/user-role but denied here.
    await router.push('/general-config/user-role/update');
    expect(router.currentRoute.value.path).toBe('/404');
    await router.push('/general-config/user-role');
    expect(router.currentRoute.value.path).toBe('/general-config/user-role');
  });

  it('renders the shell: sidebar from the session menus, breadcrumbs, country switcher', async () => {
    const { wrapper } = await start('/', {
      storedUser: { id: 1, token: 't' },
      meSession: {
        ...sessionNamed('admin'),
        country_code: [
          { code: 'id', name: 'Indonesia' },
          { code: 'vn', name: 'Vietnam' },
        ],
      },
    });
    const nav = wrapper.find('nav[aria-label="Main"]');
    expect(nav.exists()).toBe(true);
    expect(nav.text()).toContain('All Sociolla');
    expect(wrapper.find('nav[aria-label="Breadcrumb"]').text()).toContain('Home');
    expect(wrapper.text()).toContain('Indonesia');
  });

  it('switching country keeps only country_code/section/id, stores it and clears caches', async () => {
    const { router, session } = await start('/?section=s&brand=x', {
      storedUser: { id: 1, token: 't' },
      meSession: { ...sessionNamed('admin'), country_code: [{ code: 'id' }, { code: 'vn' }] },
    });
    await session.switchCountry('vn');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ country_code: 'vn', section: 's' });
    expect(session.state.activeCountry).toBe('vn');
    expect(localStorage.getItem('country_code')).toBe('vn');
  });

  it('the shell puts the active country into the URL after login (syncCountryCode)', async () => {
    const { router } = await start('/?section=s', {
      storedUser: { id: 1, token: 't' },
      meSession: { ...sessionNamed('admin'), country_code: [{ code: 'vn' }] },
    });
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/?country_code=vn&section=s');
  });

  it('timeout dialog: Try Again closes it and emits the retry action', async () => {
    const { session } = await start('/', {
      storedUser: { id: 1, token: 't' },
      meSession: { ...sessionNamed('admin'), country_code: [{ code: 'id' }] },
    });
    Object.assign(session.timeoutDialog, { open: true, action: 'getData' });
    await flushPromises();
    const dialog = document.body.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain('Etl Job is Running');
    const tryAgain = [...(dialog?.querySelectorAll('button') ?? [])].find((b) => b.textContent.includes('Try Again'));
    expect(document.activeElement).toBe(tryAgain);
    tryAgain?.click();
    await flushPromises();
    expect(session.timeoutDialog.open).toBe(false);
    expect(session.retrySignal).toEqual({ action: 'getData', seq: 1 });
  });

  it('a retired page (Heatmap) has no route: its URL shows Page not found, never the legacy app', async () => {
    const { wrapper, router } = await start('/sinclair/heatmap', {
      storedUser: { id: 1, token: 't' },
      meSession: { ...sessionNamed('admin'), country_code: [{ code: 'id' }] },
    });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('notFound');
    expect(router.currentRoute.value.meta.legacy).toBeUndefined();
    expect(wrapper.text()).toContain('Page not found');
  });

  it('routes not rebuilt are marked legacy; redirects keep the query', async () => {
    const { router } = await start('/');
    expect(router.resolve('/all-sociolla/sales').meta.legacy).toBe(true);
    expect(router.resolve('/all-sociolla/search-report').meta.legacy).toBe(false);
    expect(router.resolve('/').meta.legacy).toBe(false);
    await router.push('/b2b-sociolla/customer-purchase?country_code=id');
    expect(router.currentRoute.value.fullPath).toBe(
      '/b2b-sociolla/analysis-tool?country_code=id&section=customer-purchase',
    );
  });
});

describe('change password (legacy view/change-password.vue)', () => {
  const user = { _id: 'u1', id: 1, token: 't' };
  const meSession = { ...sessionNamed('admin'), country_code: [{ code: 'id' }] };
  const fill = async (wrapper: Awaited<ReturnType<typeof start>>['wrapper'], values: [string, string, string]) => {
    const inputs = wrapper.findAll('input');
    for (const [i, v] of values.entries()) await inputs[i]?.setValue(v);
  };

  it('a forced change sends the user to the page; no sidebar or Profile link', async () => {
    const { wrapper, router } = await start('/', { storedUser: user, meSession, forceChange: true });
    expect(router.currentRoute.value.path).toBe('/change-password');
    expect(wrapper.text()).toContain('Your password has expired');
    expect(wrapper.find('nav[aria-label="Main"]').exists()).toBe(false);
  });

  it('without the flag the page sends the user home', async () => {
    const { router } = await start('/change-password', { storedUser: user, meSession });
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/');
  });

  it('checks the form before sending', async () => {
    const { wrapper, session, requests } = await start('/', { storedUser: user, meSession, forceChange: true });
    await fill(wrapper, ['old', 'new', 'other']);
    await wrapper.get('form').trigger('submit');
    expect(session.toasts.map((t) => t.message)).toEqual(['Password Confirmation should be the same as Password']);
    expect(requests.some((r) => r.method === 'put')).toBe(false);
  });

  it('success: toast, then logout', async () => {
    const { wrapper, session, requests } = await start('/', {
      storedUser: user,
      meSession,
      forceChange: true,
      respond: (c) => (c.method === 'put' ? { success: true } : undefined),
    });
    await fill(wrapper, ['old', 'new', 'new']);
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(requests.find((r) => r.method === 'put')?.url).toBe('/users/u1/password');
    expect(session.toasts).toMatchObject([{ kind: 'success', message: 'Update Password Succeed' }]);
    expect(session.state.loggedin).toBe(false);
    expect(localStorage.getItem('USER')).toBeNull();
  });

  it('rejected: error toast and the policy box', async () => {
    const { wrapper, session } = await start('/', {
      storedUser: user,
      meSession,
      forceChange: true,
      respond: (c) =>
        c.method === 'put'
          ? { success: false }
          : c.url === '/password-policy-configs/error-message'
            ? { data: { characters: 10, last_password_not_allowed: '0' } }
            : undefined,
    });
    await fill(wrapper, ['old', 'new', 'new']);
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(session.toasts).toMatchObject([{ kind: 'error', message: 'Update Password failed' }]);
    const policy = wrapper.get('[role="alert"].jv-change-password__policy').text();
    expect(policy).toContain('*[10] minimum number of characters');
    expect(policy).toContain('*[All] previous passwords cannot be reused');
    expect(session.state.loggedin).toBe(true);
  });
});
