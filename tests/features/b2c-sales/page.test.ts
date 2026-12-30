// B2C Sociolla › Sales through the real app: route, guard, session, HTTP and query cache.
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import { start } from '../../helpers/app-harness';
import { sessionNamed } from '../../fixtures/sessions';

enableAutoUnmount(afterEach);

const NOW = new Date('2026-12-31T03:00:00Z'); // 10:00 in Jakarta
const PATH = '/b2c-sociolla/sales-new';
const SUMMARY = '/v2/sales-operation-dashboard/platform';
const FULL = {
  'b2c-sociolla.sales-operation-dashboard': { read: '1', 'export-data': '1' },
  'b2c-sociolla.data-visibility': { 'read-sales-gross': '1' },
  'b2c-sociolla.all-orders': { read: '1' },
};

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = Object.fromEntries(
    Object.entries(admin.role_permission).filter(([k]) => !k.startsWith('b2c-sociolla.')),
  );
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}

const platformRow = (source: string, i: number) => ({
  order_source: source,
  business_unit: 'SBI',
  order: String(100 - i * 10),
  qty: String(250 - i * 20),
  qty_net: String(200),
  sales: String(1_000_000 - i * 100_000),
  total_paid: String(1_100_000),
  net_revenue_mp: String(900_000),
  net_revenue_cp: String(800_000),
  net_revenue_target: String(1_000_000),
});
const SOURCES = [
  'sociolla',
  'shopee',
  'tokopedia',
  'lazada',
  'tiktok',
  'blibli',
  'lilla',
  'zalora',
  'jdid',
  'bukalapak',
  'b2b',
  'gojek',
];

async function open(path: string, perms = FULL) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(perms),
    respond: (c: InternalAxiosRequestConfig) => {
      if (c.url === '/v2/check-permission') return { success: true };
      if (c.url === '/v2/platforms') return { success: true, data: SOURCES.map((p) => ({ id: p, order_platform: p })) };
      if (c.url === SUMMARY)
        return {
          success: true,
          data: {
            data: SOURCES.map(platformRow),
            recordsTotal: String(SOURCES.length),
            data_footer: { grand_total: { order: '9999', sales: '5000000' } },
          },
        };
      return undefined;
    },
  });
  await flushPromises();
  return app;
}
const summaryCalls = (app: Awaited<ReturnType<typeof open>>) => app.requests.filter((r) => r.url === SUMMARY);

afterEach(() => {
  vi.useRealTimers();
});

describe('B2C Sociolla › Sales', () => {
  it('shows the permitted tabs and loads nothing before Search, even from a link', async () => {
    const app = await open(`${PATH}?section=sales-operation-dashboard&value_type=gross`);
    const tabs = app.wrapper.findAll('[role="tab"]').map((t) => t.text());
    expect(tabs).toEqual(['Sales Operation Dashboard', 'All Order']);
    expect(app.wrapper.text()).toContain('Choose your filters, then press Search');
    expect(summaryCalls(app)).toHaveLength(0);
  });

  it('searches with the form filters, writes them to the URL and shows the Sales Summary', async () => {
    const app = await open(PATH);
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    const call = summaryCalls(app)[0];
    expect(call?.params).toMatchObject({
      report_type: 'top_platform_store',
      is_no_limit: true,
      start_date: '2026-12-01',
      end_date: '2026-12-31',
      start_date_compare: '2026-11-01',
      end_date_compare: '2026-11-30',
      value_type: 'gross',
    });
    expect(app.router.currentRoute.value.query).toMatchObject({
      section: 'sales-operation-dashboard',
      start_date_new: '2026-12-01',
      value_type: 'gross',
    });
    const text = app.wrapper.text();
    expect(text).toContain('Filters used');
    expect(text).toContain('Main Period (MP): 01/Dec/2026');
    const body = app.wrapper.findAll('.ui-table tbody tr');
    expect(body).toHaveLength(10); // page 1 of 12 rows
    const foot = app.wrapper.findAll('.ui-table tfoot tr').map((r) => r.text());
    expect(foot[0]).toContain('Subtotal');
    expect(foot[1]).toContain('Grand Total');
    expect(foot[1]).toContain('9.999'); // the jarvis-api total, Indonesian formatting
  });

  it('shows a notice instead of the Sales Summary when the role cannot see that Value Type', async () => {
    const app = await open(`${PATH}?section=sales-operation-dashboard&value_type=net`);
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    expect(summaryCalls(app)).toHaveLength(0);
    expect(app.wrapper.text()).toContain('Sales Summary is not available for this Value Type');
  });

  it('opens tabs not rebuilt yet in the current Jarvis', async () => {
    const app = await open(`${PATH}?section=all-order`);
    const link = app.wrapper.findAll('a').find((a) => a.text() === 'Open All Order');
    expect(link?.attributes('href')).toMatch(/\/b2c-sociolla\/sales-new\?section=all-order$/);
    expect(app.wrapper.text()).toContain('All Order is still in the current Jarvis');
  });

  it('Reset returns the form and URL to the defaults and clears the results', async () => {
    const app = await open(`${PATH}?section=sales-operation-dashboard&start_date_new=2026-10-01`);
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    const reset = app.wrapper.findAll('button').find((b) => b.text() === 'Reset');
    await reset?.trigger('click');
    await flushPromises();
    expect(app.router.currentRoute.value.query).toEqual({ country_code: 'id', section: 'sales-operation-dashboard' });
    expect(app.wrapper.text()).toContain('Choose your filters, then press Search');
  });
});
