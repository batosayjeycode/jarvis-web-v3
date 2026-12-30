// General Config > User Role Permission Menu through the real app: route, guard, session, HTTP, export dialog.
import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { confirmExport, isExportRequest, queuedExport } from '../../helpers/export-dialog';
import { sessionNamed } from '../../fixtures/sessions';

enableAutoUnmount(afterEach);

const ROLE = 'general-config.user-roles';
const MENU = 'soco_review'; // soco.review: read, export-data, show-email-customer
const PATH = `/general-config/user-role-permission-menu?menu_name=${MENU}`;
const KEY = 'soco.review';

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = Object.fromEntries(Object.entries(admin.role_permission).filter(([k]) => k !== ROLE));
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}
const WRITE = { [ROLE]: { read: '1', write: '1' } };

const roles = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    _id: `id${String(i + 1)}`,
    role_name: `Role ${String(i + 1).padStart(3, '0')}`,
    role_desc: i === 0 ? null : `Desc ${String(i + 1)}`,
    permission: { [KEY]: { read: i % 2 ? 0 : '1', 'export-data': 0, 'show-email-customer': 0, 'other-action': '1' } },
  }));

interface Opts {
  perms?: Record<string, Record<string, string>>;
  total?: number;
  fail?: StartOptions['fail'];
  saveOk?: boolean;
}
async function open(path: string, opts: Opts = {}) {
  const all = roles(opts.total ?? 3);
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? WRITE),
    respond: (c: InternalAxiosRequestConfig) => {
      if (isExportRequest(c)) return queuedExport('User Role Permission Menu - soco_review.csv');
      if (c.url === '/v2/check-permission') return { success: true };
      if (c.url === '/user-roles/bulk') return { success: opts.saveOk ?? true, data: {} };
      if (c.url === '/user-roles') {
        const p = c.params as { skip: number; limit: number };
        return { success: true, data: all.slice(p.skip, p.skip + p.limit) };
      }
      return undefined;
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
  });
  await settle();
  const lists = () => app.requests.filter((r) => r.url === '/user-roles' && !isExportRequest(r));
  const saves = () => app.requests.filter((r) => r.url === '/user-roles/bulk');
  return { ...app, lists, saves };
}

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) await flushPromises();
}
async function search(w: VueWrapper): Promise<void> {
  await w.find('form.role-filters').trigger('submit');
  await settle();
}
const button = (w: VueWrapper, label: string) =>
  must(
    w.findAll('button').find((b) => text(b.element).startsWith(label)),
    label,
  );
const box = (w: VueWrapper, label: string) =>
  must(
    w.findAll('input[type="checkbox"]').find((i) => text(i.element.parentElement) === label),
    label,
  );
const dialogButton = (label: string): HTMLButtonElement =>
  must(
    [...document.body.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find(
      (b) => text(b) === label,
    ),
    label,
  );
const bodyOf = (c: InternalAxiosRequestConfig): unknown => JSON.parse(String(c.data));

describe('ADR-014: roles load only on Search', () => {
  it('opening (even with legacy filters in the URL) loads nothing and fills the form', async () => {
    const { wrapper, lists } = await open(`${PATH}&role_name=admin&${KEY}.read=1&sort=-role_name&skip=10`);
    expect(lists()).toHaveLength(0);
    expect(wrapper.text()).toContain('Press Search to see the roles');
    expect((wrapper.find('form.role-filters input').element as HTMLInputElement).value).toBe('admin');
    expect(wrapper.text()).toContain('Filter by permission');
  });

  it('Search sends the legacy filter JSON and the menu keys, and loads every role in chunks of 500', async () => {
    const { wrapper, lists, router } = await open(`${PATH}&role_name=Ad(min&${KEY}.export-data=-1`, { total: 620 });
    await search(wrapper);
    expect(lists().map((r) => r.params)).toEqual([
      expect.objectContaining({
        filter: JSON.stringify({ role_name: { $options: 'i', $regex: 'ad\\(min' }, [`${KEY}.export-data`]: -1 }),
        permission: [KEY],
        skip: 0,
        limit: 500,
      }),
      expect.objectContaining({ skip: 500, limit: 500 }),
    ]);
    expect(wrapper.text()).toContain('620 role(s)');
    expect(router.currentRoute.value.query).toMatchObject({ menu_name: MENU, role_name: 'Ad(min' });
  });

  it('paging and sorting stay local', async () => {
    const { wrapper, lists } = await open(PATH, { total: 25 });
    await search(wrapper);
    expect(wrapper.findAll('tbody tr')).toHaveLength(11); // "All roles on this page" + 10
    await button(wrapper, 'Role Name').trigger('click');
    await button(wrapper, 'Role Name').trigger('click');
    await settle();
    expect(text(wrapper.findAll('tbody tr')[1]?.element)).toContain('Role 025');
    await button(wrapper, 'Next').trigger('click');
    await settle();
    expect(lists()).toHaveLength(1);
  });

  it('a failed load shows an error with Try again', async () => {
    let failing = true;
    const { wrapper, lists } = await open(PATH, {
      fail: (c) => (failing && c.url === '/user-roles' ? 500 : undefined),
    });
    await search(wrapper);
    failing = false;
    await button(wrapper, 'Try again').trigger('click');
    await settle();
    expect(lists()).toHaveLength(2);
    expect(wrapper.text()).toContain('Role 001');
  });
});

describe('editing and saving', () => {
  it('ticks, saves only changed roles with their other actions kept, and shows the result without reloading', async () => {
    const { wrapper, lists, saves } = await open(PATH);
    await search(wrapper);
    expect((box(wrapper, 'Review Read for Role 001').element as HTMLInputElement).checked).toBe(true);
    await box(wrapper, 'Review Export Data for Role 002').setValue(true);
    expect(wrapper.text()).toContain('1 role(s) with unsaved changes');
    await button(wrapper, 'Save (1)').trigger('click');
    await settle();
    expect(saves()).toHaveLength(1);
    expect(bodyOf(must(saves()[0]))).toMatchObject({
      data: [
        {
          _id: 'id2',
          role_name: 'Role 002',
          role_desc: 'Desc 2',
          permission: { [KEY]: { read: 0, 'export-data': 1, 'show-email-customer': 0, 'other-action': '1' } },
        },
      ],
    });
    expect(wrapper.text()).not.toContain('unsaved changes');
    expect((box(wrapper, 'Review Export Data for Role 002').element as HTMLInputElement).checked).toBe(true);
    expect(lists()).toHaveLength(1);
  });

  it('a column of the page can be ticked at once; Check all ticks everything on the page', async () => {
    const { wrapper } = await open(PATH);
    await search(wrapper);
    const all = box(wrapper, 'Review Read for all roles on this page');
    expect(all.attributes('aria-checked')).toBe('mixed');
    await all.setValue(true);
    expect((box(wrapper, 'Review Read for Role 002').element as HTMLInputElement).checked).toBe(true);
    await button(wrapper, 'Check all on this page').trigger('click');
    expect(wrapper.findAll('tbody input[type="checkbox"]').every((i) => (i.element as HTMLInputElement).checked)).toBe(
      true,
    );
    expect(button(wrapper, 'Uncheck all on this page').exists()).toBe(true);
  });

  it('a refused save says so and keeps the changes', async () => {
    const { wrapper, session } = await open(PATH, { saveOk: false });
    await search(wrapper);
    await box(wrapper, 'Review Export Data for Role 001').setValue(true);
    await button(wrapper, 'Save').trigger('click');
    await settle();
    expect(session.toasts.map((t) => t.message)).toContain('The permissions could not be saved. Please try again.');
    expect(wrapper.text()).toContain('1 role(s) with unsaved changes');
  });

  it('Search with unsaved changes asks first; Keep editing keeps them, Discard searches', async () => {
    const { wrapper, lists } = await open(PATH);
    await search(wrapper);
    await box(wrapper, 'Review Export Data for Role 001').setValue(true);
    await search(wrapper);
    expect(lists()).toHaveLength(1);
    dialogButton('Keep editing').click();
    await settle();
    expect(wrapper.text()).toContain('1 role(s) with unsaved changes');
    await search(wrapper);
    dialogButton('Discard changes').click();
    await settle();
    expect(lists()).toHaveLength(2);
    expect(wrapper.text()).not.toContain('unsaved changes');
  });

  it('leaving with unsaved changes asks first', async () => {
    const { wrapper, router } = await open(PATH);
    await search(wrapper);
    await box(wrapper, 'Review Export Data for Role 001').setValue(true);
    await router.push('/').catch(() => undefined);
    await settle();
    expect(router.currentRoute.value.path).toBe('/general-config/user-role-permission-menu');
    dialogButton('Discard changes').click();
    await settle();
    // Home is a lazy route: wait for its chunk.
    await vi.waitFor(() => {
      expect(router.currentRoute.value.path).toBe('/');
    });
  });
});

describe('permissions and menus', () => {
  it('read only: boxes are disabled, no Save, no Check all', async () => {
    const { wrapper } = await open(PATH, { perms: { [ROLE]: { read: '1' } } });
    await search(wrapper);
    expect(wrapper.findAll('tbody input[type="checkbox"]').every((i) => i.attributes('disabled') !== undefined)).toBe(
      true,
    );
    expect(wrapper.findAll('button').some((b) => text(b.element).startsWith('Save'))).toBe(false);
    expect(wrapper.text()).toContain('Changing them needs write access');
  });

  it('an unknown menu says so and loads nothing', async () => {
    const { wrapper, lists } = await open('/general-config/user-role-permission-menu?menu_name=nope');
    expect(wrapper.text()).toContain('This menu has no permissions to configure');
    expect(wrapper.find('form.role-filters').exists()).toBe(false);
    expect(lists()).toHaveLength(0);
  });

  it('CSV queues the legacy background export, checking read access (the menu has no export-data)', async () => {
    const { wrapper, requests } = await open(`${PATH}&role_name=cs`);
    await search(wrapper);
    await button(wrapper, 'CSV').trigger('click');
    await settle();
    await confirmExport();
    expect(must(requests.find((r) => r.url === '/v2/check-permission')).params).toMatchObject({
      permission: ROLE,
      action: 'read',
    });
    expect(must(requests.find(isExportRequest)).params).toMatchObject({
      filter: JSON.stringify({ role_name: { $options: 'i', $regex: 'cs' } }),
      listMenuPermission: JSON.stringify({ [KEY]: ['read', 'export-data', 'show-email-customer'] }),
      is_export_csv: 1,
      send_to_worker: true,
    });
  });
});
