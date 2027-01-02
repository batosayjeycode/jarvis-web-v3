// All Sociolla > Export Report through the real app: route, guard, session, HTTP, query cache and the shared
// export dialog. The report is picked through the URL (`?report=`), as a shared link would.
import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import UiSelect from '@/ui/primitives/UiSelect.vue';
import { start } from '../../helpers/app-harness';
import { confirmExport, exportDialog, isExportRequest, queuedExport } from '../../helpers/export-dialog';
import { must } from '../../helpers/must';
import { sessionNamed } from '../../fixtures/sessions';

enableAutoUnmount(afterEach);

const NOW = new Date('2026-12-28T03:00:00Z'); // 28 Dec in Jakarta
const PATH = '/all-sociolla/export-report';
const role = (perm: string) => `all-sociolla.export-report-${perm}`;
const EXPORT = { read: '1', 'export-data': '1' };
const OPTION_URLS = [
  '/v2/platforms',
  '/v2/b2c/order-types',
  '/v2/brands/list-name',
  '/v2/store/list',
  '/v2/tracker-sources',
  '/v2/b2c/cities',
  '/v2/b2c/provinces',
];

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = Object.fromEntries(
    Object.entries(admin.role_permission).filter(
      ([k]) => !k.startsWith('all-sociolla.export-report') && k !== 'general-config.user-roles',
    ),
  );
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}

const ALL = {
  [role('socobox')]: EXPORT,
  [role('gwp-order')]: EXPORT,
  [role('cart-product-log-delete')]: EXPORT,
  [role('user-review')]: EXPORT,
  [role('top-sku')]: { read: '1' },
};

async function open(path: string, perms: Record<string, Record<string, string>> = ALL) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(perms),
    respond: (c: InternalAxiosRequestConfig) => {
      if (isExportRequest(c)) return queuedExport('report.csv');
      if (c.url === '/v2/check-permission') return { success: true };
      if (c.url === '/v2/platforms')
        return {
          success: true,
          data: [
            { order_platform: 'sociolla_web', business_unit: 'Sociolla' },
            { order_platform: 'sociolla_offline_store', business_unit: 'Sociolla' },
          ],
        };
      if (c.url === '/v2/b2c/order-types') return { success: true, data: [{ order_type: 'Normal' }] };
      return undefined;
    },
  });
  await settle();
  const optionRequests = () => app.requests.map((r) => String(r.url)).filter((u) => OPTION_URLS.includes(u));
  return { ...app, optionRequests };
}
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await flushPromises();
};
const reportSelect = (w: VueWrapper) => w.findAllComponents(UiSelect)[0];
const reportNames = (w: VueWrapper) =>
  (must(reportSelect(w)).props('options') as readonly { label: string }[]).map((o) => o.label);
const button = (w: VueWrapper, label: string) => w.findAll('button').find((b) => b.text().trim() === label);
async function exportIt(w: VueWrapper): Promise<void> {
  await w.find('form.report-filters').trigger('submit');
  await settle();
}

describe('Export Report', () => {
  it('lists only the reports the role can read or export, and loads nothing before one is chosen', async () => {
    const { wrapper, optionRequests } = await open(PATH);
    expect(wrapper.find('h1').text()).toBe('Export Report');
    expect(reportNames(wrapper)).toEqual([
      'GWP Order',
      'Socobox Report',
      'Check User Review',
      'Top SKU Per City or Province',
      'Cart Product Log - Delete',
    ]);
    expect(wrapper.text()).toContain('Choose a report');
    expect(wrapper.text()).toContain('5 reports are available to you');
    expect(optionRequests()).toEqual([]);
    expect(wrapper.text()).not.toContain('Config Permission');
  });

  it('shows the Config Permission link to roles that can read user roles', async () => {
    const { wrapper } = await open(PATH, { ...ALL, 'general-config.user-roles': { read: '1' } });
    const link = must(wrapper.findAll('a').find((a) => a.text().includes('Config Permission')));
    expect(link.attributes('href')).toBe(
      '/general-config/user-role-permission-menu?menu_name=all_sociolla_export_report',
    );
  });

  it('a role without any Export Report permission is kept out by the route guard', async () => {
    const { router } = await open(PATH, {});
    expect(router.currentRoute.value.path).not.toBe(PATH);
  });

  it('ignores a report in the URL the role cannot see', async () => {
    const { wrapper } = await open(`${PATH}?report=automation-query-wishlist`);
    expect(wrapper.find('form.report-filters').exists()).toBe(false);
    expect(wrapper.text()).toContain('Choose a report');
  });

  it('loads only the option lists the chosen report needs', async () => {
    const gwp = await open(`${PATH}?report=automation-query-gwp`);
    expect(gwp.optionRequests().sort()).toEqual(['/v2/b2c/order-types', '/v2/platforms', '/v2/store/list']);
    gwp.wrapper.unmount();
    const top = await open(`${PATH}?report=automation-query-top-sku`);
    expect(top.optionRequests().sort()).toEqual(['/v2/b2c/cities', '/v2/b2c/provinces', '/v2/platforms']);
  });

  it('blocks Export until the required filter is set, then queues the background export', async () => {
    const { wrapper, requests } = await open(`${PATH}?report=automation-query-socobox`);
    await exportIt(wrapper);
    expect(wrapper.text()).toContain('Enter the freebies ID.');
    expect(exportDialog()).toBeNull();

    await wrapper.find('form.report-filters input').setValue(' 42 ');
    await settle();
    expect(wrapper.text()).not.toContain('Enter the freebies ID.');
    await exportIt(wrapper);
    expect(exportDialog()).not.toBeNull();
    await confirmExport();
    await settle();
    const queued = must(requests.find(isExportRequest));
    expect(queued.url).toBe('/v2/automation-query-socobox');
    expect(queued.params).toMatchObject({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      freebies_id: '42',
      is_export_csv: 1,
      fname: 'Export Report - Automation Query Socobox',
      send_to_worker: true,
      send_to_email: 'u@example.test',
    });
  });

  it('exports Cart Product Log - Delete as Excel with the dates only', async () => {
    const { wrapper, requests } = await open(`${PATH}?report=cart-product-log-delete`);
    await exportIt(wrapper);
    await confirmExport();
    await settle();
    const queued = must(requests.find(isExportRequest));
    expect(queued.url).toBe('/v2/all/export-report/cart-product-log-delete');
    expect(queued.params).toMatchObject({ is_export_excel: 1, fname: 'Cart Product Log - Delete' });
    expect(Object.keys(queued.params as object).sort()).toEqual(
      ['country_code', 'end_date', 'fname', 'is_export_excel', 'send_to_email', 'send_to_worker', 'start_date'].sort(),
    );
  });

  it('a role that can only read a report sees its filters without Export', async () => {
    const { wrapper } = await open(`${PATH}?report=automation-query-top-sku`);
    expect(wrapper.find('form.report-filters').exists()).toBe(true);
    expect(button(wrapper, 'Export')).toBeUndefined();
    expect(wrapper.text()).toContain('You can see this report but not export it.');
  });

  it('Check User Review points to the current Jarvis when uploads are not set up, and needs the file', async () => {
    const { wrapper } = await open(`${PATH}?report=automation-query-check-user-review`);
    expect(wrapper.text()).toContain('File upload is not set up in this Jarvis.');
    expect(must(wrapper.findAll('a').find((a) => a.text().includes('current Jarvis'))).attributes('href')).toMatch(
      /\/all-sociolla\/export-report$/,
    );
    await exportIt(wrapper);
    expect(wrapper.text()).toContain('Upload the CSV file of users.');
    expect(exportDialog()).toBeNull();
  });

  it('starts another report from its defaults', async () => {
    const { wrapper, router } = await open(`${PATH}?report=automation-query-socobox`);
    await wrapper.find('form.report-filters input').setValue('42');
    await router.replace(`${PATH}?report=cart-product-log-delete`);
    await settle();
    await router.replace(`${PATH}?report=automation-query-socobox`);
    await settle();
    expect((wrapper.find('form.report-filters input').element as HTMLInputElement).value).toBe('');
  });
});
