// General Config > Permission through the real app: route, guard, session, HTTP, export dialog.
import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import { start } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { confirmExport, isExportRequest, queuedExport } from '../../helpers/export-dialog';
import { sessionNamed } from '../../fixtures/sessions';

enableAutoUnmount(afterEach);

const PATH = '/general-config/permission';
const KEYS = [
  'general-config.users',
  'general-config.user-roles',
  'general-config.user-logs',
  'general-config.password-policy-configuration',
];
const ALL = {
  'general-config.users': { read: '1', update: '1' },
  'general-config.user-roles': { read: '1', write: '1', update: '1', delete: '1', 'read-privilege': '1' },
  'general-config.user-logs': { read: '1' },
  'general-config.password-policy-configuration': { read: '1' },
};

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const rest = Object.fromEntries(Object.entries(admin.role_permission).filter(([k]) => !KEYS.includes(k)));
  return { ...admin, role_permission: { ...rest, ...perms }, country_code: [{ code: 'id' }] };
}

const users = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    _id: `u${String(i + 1)}`,
    id: i + 1,
    user_profile_picture: 'NULL',
    user_name: `User ${String(i + 1).padStart(3, '0')}`,
    user_email: `user${String(i + 1)}@example.com`,
    role_name: 'Admin',
    created_by: { name: 'Bo' },
    is_active: i % 2 === 0,
    is_monitored: true,
    created_at: '2026-11-01T03:00:00.000Z',
  }));
const roles = [
  {
    _id: 'r1',
    id: 1,
    role_name: 'Admin',
    role_desc: 'All',
    total_user_applied: 3,
    user_applied: 2,
    is_monitored: true,
  },
  { _id: 'r2', id: 2, role_name: 'Unused', role_desc: '', total_user_applied: 0, user_applied: 0, is_monitored: false },
];

interface Opts {
  perms?: Record<string, Record<string, string>>;
  userTotal?: number;
  copyOk?: boolean;
}
async function open(path: string, opts: Opts = {}) {
  const all = users(opts.userTotal ?? 3);
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? ALL),
    respond: (c: InternalAxiosRequestConfig) => {
      if (isExportRequest(c)) return queuedExport('Users.csv');
      if (c.url === '/v2/check-permission') return { success: true };
      if (c.url === '/users/count') return { success: true, data: all.length };
      if (c.url === '/users') {
        const p = c.params as { skip: number; limit: number };
        return { success: true, data: all.slice(p.skip, p.skip + p.limit) };
      }
      if (c.url === '/user-roles/copy') {
        return opts.copyOk === false
          ? { success: false }
          : { success: true, data: { _id: 'r3', id: 3, role_name: 'Admin 2', total_user_applied: 0 } };
      }
      if (c.url === '/user-roles/r2' && c.method === 'delete') return { success: true };
      if (c.url === '/user-roles') return { success: true, data: roles };
      return undefined;
    },
  });
  await settle();
  const calls = (url: string) => app.requests.filter((r) => r.url === url && !isExportRequest(r));
  return { ...app, calls };
}

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await flushPromises();
}
async function search(w: VueWrapper): Promise<void> {
  await w.find('form.tab-filters').trigger('submit');
  await settle();
}
const button = (w: VueWrapper, label: string) =>
  must(
    w.findAll('button').find((b) => text(b.element).startsWith(label)),
    label,
  );
const tabs = (w: VueWrapper): string[] => w.findAll('[role="tab"]').map((t) => text(t.element));
const rowsText = (w: VueWrapper): string[] =>
  w.findAll('tbody tr').map((r) =>
    r
      .findAll('td')
      .map((c) => text(c.element))
      .join(' '),
  );
const field = (w: VueWrapper, label: string) =>
  must(
    w.findAll('.jv-field').find((f) => text(f.find('label').element) === label),
    label,
  ).find('input');
const dialogButton = (role: string, label: string): HTMLButtonElement =>
  must(
    [...document.body.querySelectorAll<HTMLButtonElement>(`[role="${role}"] button`)].find((b) => text(b) === label),
    label,
  );

describe('Permission page', () => {
  it('opens in v3 (not legacy) on the User tab and loads nothing until Search; the URL fills the form', async () => {
    const { wrapper, requests } = await open(`${PATH}?user_name=ann&created_at_date_from=2026-11-01`);
    expect(tabs(wrapper)).toEqual(['User', 'User Role', 'User Logs', 'Password Policy Config']);
    expect(wrapper.text()).toContain('Press Search to see the users');
    expect(requests.filter((r) => r.url === '/users' || r.url === '/users/count')).toHaveLength(0);
    expect((field(wrapper, 'User Name').element as HTMLInputElement).value).toBe('ann');
    // A "More filters" value opens that section.
    expect(wrapper.find('#users-more-filters').isVisible()).toBe(true);
  });

  it('shows only the tabs the user may read; without User access it opens User Role', async () => {
    const { wrapper } = await open(PATH, { perms: { 'general-config.user-roles': { read: '1' } } });
    expect(tabs(wrapper)).toEqual(['User Role']);
    expect(wrapper.text()).toContain('Press Search to see the roles');
    expect(wrapper.text()).toContain('Config Permission');
    expect(wrapper.text()).not.toContain('Add New');
  });

  it('header links follow legacy: Config Permission for the tab, Add New with user-roles write', async () => {
    const { wrapper } = await open(PATH);
    const links = wrapper.findAll('a').map((a) => [text(a.element), a.attributes('href')]);
    expect(links).toContainEqual([
      'Config Permission',
      '/general-config/user-role-permission-menu?menu_name=config_user_page',
    ]);
    expect(links).toContainEqual(['Add New', '/general-config/user/update']);
  });

  it('User Search sends the legacy filter in chunks of 100 with the count, and writes the URL', async () => {
    const { wrapper, calls, router } = await open(`${PATH}?user_name=An(n&is_active=true`, { userTotal: 150 });
    await search(wrapper);
    const filter = JSON.stringify({ user_name: { $regex: 'an\\(n', $options: 'i' }, is_active: true });
    expect(calls('/users').map((r) => r.params)).toEqual([
      expect.objectContaining({ filter, skip: 0, limit: 100, fields: expect.stringContaining('user_email') }),
    ]);
    expect(calls('/users/count').map((r) => r.params)).toEqual([expect.objectContaining({ filter })]);
    expect(wrapper.text()).toContain('150 users');
    expect(wrapper.text()).toContain('100 loaded');
    expect(rowsText(wrapper)[0]).toContain('User 001');
    expect(rowsText(wrapper)[0]).toContain('01/Nov/2026 10:00:00');
    expect(router.currentRoute.value.query).toEqual({ country_code: 'id', user_name: 'An(n', is_active: 'true' });
  });

  it('a sort before every user is loaded is one request: the first 100 in the API order, with _id as tie-breaker', async () => {
    const { wrapper, calls } = await open(PATH, { userTotal: 150 });
    await search(wrapper);
    const header = () =>
      must(
        wrapper.findAll('th button').find((b) => text(b.element).startsWith('User Name')),
        'User Name header',
      );
    await header().trigger('click');
    await settle();
    await header().trigger('click');
    await settle();
    expect(calls('/users').map((r) => r.params as { sort: string; skip: number; limit: number })).toEqual([
      expect.objectContaining({ sort: '_id', skip: 0, limit: 100 }),
      expect.objectContaining({ sort: 'user_name,_id', skip: 0, limit: 100 }),
      expect.objectContaining({ sort: '-user_name,-_id', skip: 0, limit: 100 }),
    ]);
    expect(wrapper.find('th button').exists()).toBe(true);
    // The avatar and action columns never sort.
    expect(wrapper.findAll('th button').some((b) => text(b.element).startsWith('Avatar'))).toBe(false);
  });

  it('an invalid filter is reported and nothing is requested', async () => {
    const { wrapper, calls, session } = await open(`${PATH}?id=1.5`);
    await search(wrapper);
    expect(calls('/users')).toHaveLength(0);
    expect(session.toasts.map((t) => t.message)).toContain('ID must be a whole number.');
  });

  it('User rows link to the legacy edit page only with update access', async () => {
    const { wrapper } = await open(PATH);
    await search(wrapper);
    expect(wrapper.find('a[aria-label="Edit User 001"]').attributes('href')).toBe('/general-config/user/update?id=u1');
    const readOnly = await open(PATH, { perms: { 'general-config.users': { read: '1' } } });
    await search(readOnly.wrapper);
    expect(readOnly.wrapper.find('a[aria-label="Edit User 001"]').exists()).toBe(false);
    expect(readOnly.wrapper.text()).not.toContain('Add New');
  });

  it('User CSV queues the legacy background export with the searched filter, checking read access', async () => {
    const { wrapper, requests } = await open(`${PATH}?role_name=ad`);
    await search(wrapper);
    await button(wrapper, 'CSV').trigger('click');
    await settle();
    await confirmExport();
    expect(must(requests.find((r) => r.url === '/v2/check-permission')).params).toMatchObject({
      permission: 'general-config.users',
      action: 'read',
    });
    expect(must(requests.find(isExportRequest)).params).toMatchObject({
      filter: JSON.stringify({ role_name: { $regex: 'ad', $options: 'i' } }),
      send_to_worker: true,
    });
  });
});

describe('User Role tab', () => {
  it('Search loads every role without the permission pipeline and shows the legacy columns', async () => {
    const { wrapper, calls } = await open(`${PATH}?section=user-role&role_name=adm`);
    await search(wrapper);
    expect(calls('/user-roles').map((r) => r.params)).toEqual([
      expect.objectContaining({
        filter: JSON.stringify({ role_name: { $regex: 'adm', $options: 'i' } }),
        is_not_pipeline: true,
        skip: 0,
        limit: 500,
      }),
    ]);
    expect(wrapper.text()).toContain('2 roles');
    expect(rowsText(wrapper)[0]).toMatch(/Admin All 3 2 Active/);
    expect(wrapper.find('a[aria-label="Permission for Admin"]').attributes('href')).toBe(
      '/general-config/user-role/permission/r1',
    );
  });

  it('Delete is only possible for a role no user has; it asks, deletes, and drops the row without reloading', async () => {
    const { wrapper, calls, requests, session } = await open(`${PATH}?section=user-role`);
    await search(wrapper);
    expect(wrapper.find('button[aria-label="Delete Admin"]').attributes('disabled')).toBeDefined();
    await wrapper.find('button[aria-label="Delete Unused"]').trigger('click');
    await settle();
    dialogButton('alertdialog', 'Delete').click();
    await settle();
    expect(requests.filter((r) => r.method === 'delete').map((r) => r.url)).toEqual(['/user-roles/r2']);
    expect(calls('/user-roles')).toHaveLength(1);
    expect(rowsText(wrapper).some((r) => r.includes('Unused'))).toBe(false);
    expect(session.toasts.map((t) => t.message)).toContain('Role "Unused" deleted.');
  });

  it('Copy As posts the new name and adds the role at the top without reloading', async () => {
    const { wrapper, calls, requests } = await open(`${PATH}?section=user-role`);
    await search(wrapper);
    await wrapper.find('button[aria-label="Copy As Admin"]').trigger('click');
    await settle();
    const input = must(document.body.querySelector<HTMLInputElement>('#copy-role-form input'), 'name');
    expect(input.value).toBe('Admin copy');
    input.value = 'Admin 2';
    input.dispatchEvent(new Event('input'));
    await settle();
    dialogButton('dialog', 'Copy').click();
    await settle();
    expect(JSON.parse(String(must(requests.find((r) => r.url === '/user-roles/copy')).data))).toMatchObject({
      role_name: 'Admin 2',
      ref_role_id: 'r1',
    });
    expect(calls('/user-roles')).toHaveLength(1);
    expect(rowsText(wrapper)[0]).toContain('Admin 2');
  });

  it('a failed copy keeps the dialog open and says so', async () => {
    const { wrapper, session } = await open(`${PATH}?section=user-role`, { copyOk: false });
    await search(wrapper);
    await wrapper.find('button[aria-label="Copy As Admin"]').trigger('click');
    await settle();
    dialogButton('dialog', 'Copy').click();
    await settle();
    expect(session.toasts.map((t) => t.message)).toContain('The role could not be copied. Please try again.');
    expect(document.body.querySelector('#copy-role-form')).not.toBeNull();
  });

  it('read-only access shows no action column', async () => {
    const { wrapper } = await open(`${PATH}?section=user-role`, {
      perms: { 'general-config.user-roles': { read: '1' } },
    });
    await search(wrapper);
    expect(wrapper.findAll('th').map((t) => text(t.element))).not.toContain('Action');
  });
});

describe('tabs not rebuilt yet', () => {
  it('User Logs links to the current Jarvis with the same section', async () => {
    const { wrapper, requests } = await open(`${PATH}?section=user-logs`);
    expect(wrapper.text()).toContain('User Logs is still in the current Jarvis');
    expect(must(wrapper.findAll('a').find((a) => text(a.element) === 'Open User Logs')).attributes('href')).toMatch(
      /\/general-config\/permission\?section=user-logs$/,
    );
    expect(requests.filter((r) => r.url === '/user-logs')).toHaveLength(0);
  });
});
