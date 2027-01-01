// B2C Sociolla › Sales through the real app: route, guard, session, HTTP and query cache.
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import type { InternalAxiosRequestConfig } from 'axios';
import { start } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { sessionNamed } from '../../fixtures/sessions';

// jsdom cannot draw ECharts: a stand-in shows the categories and series it got (UiChart's own tests cover it).
vi.mock('@/ui/chart/echarts', () => ({
  default: defineComponent({
    props: { option: { type: Object, required: true } },
    setup: (props) => () => {
      const o = props.option as { series: { name: string; data: unknown[] }[]; xAxis?: { data?: string[] } };
      return h(
        'div',
        { class: 'chart-stub' },
        JSON.stringify({ x: o.xAxis?.data, series: o.series.map((s) => s.name) }),
      );
    },
  }),
}));

enableAutoUnmount(afterEach);

const NOW = new Date('2026-12-31T03:00:00Z'); // 10:00 in Jakarta
const PATH = '/b2c-sociolla/sales-new';
const SUMMARY = '/v2/sales-operation-dashboard/platform';
const PERIOD = '/v2/sales-operation-dashboard/period';
const OVD = '/v2/order-value-distributions';
const MATRIX = '/v2/order-value-distribution-config';
const CONTRIB = '/v2/sales-operation-dashboard/sales-contributions';
const INSIGHT = '/v2/sales-operation-dashboard/visual-insights';
const TOP = '/v2/sales/top';
const FOOTFALL = '/v2/footfalls';
const NPS = '/v2/net-promotor-scores';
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

async function open(path: string, perms: Record<string, Record<string, string>> = FULL) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(perms),
    respond: (c: InternalAxiosRequestConfig) => {
      if (c.url === '/v2/check-permission') return { success: true };
      if (c.url === '/v2/platforms') return { success: true, data: SOURCES.map((p) => ({ id: p, order_platform: p })) };
      if (c.url === PERIOD)
        return {
          success: true,
          data: {
            mp: [{ order_mp_202612: '100', order_cp_202611: '80', order_growth_202612: '25.00' }],
            platform: [{ order_source: 'shopee', order_mp_202612: '40', order_cp_202611: '50' }],
            store: [],
          },
        };
      if (c.url === OVD)
        return { success: true, data: { mp: [{ order_date: '2026-12', range: '0 - 100K', order_count: '9' }] } };
      if (c.url === MATRIX && c.method === 'get')
        return {
          success: true,
          data: { data: [{ id: 1, range_type: '0 - 100K', from_value: '0', to_value: '100000' }] },
        };
      if (c.url === MATRIX && c.method === 'post') return { success: true, data: {} };
      if (c.url === CONTRIB)
        return {
          success: true,
          data: { mp: [{ period: '2026-12', order: '10' }], platform: [{ order_source: 'shopee', order: '7' }] },
        };
      if (c.url === INSIGHT)
        return { success: true, data: { mp: [{ period: '2026-12', gender: 'female', order: '6' }] } };
      if (c.url === TOP)
        return {
          success: true,
          data: {
            recordsTotal: 1,
            data: [
              { brand_name: 'Wardah', brand_type: 'Internal Brand', default_category: 'Serum', qty: '5', qty_cp: '4' },
            ],
            data_footer: { grand_total: { qty: '50', qty_cp: '40' } },
          },
        };
      if (c.url === FOOTFALL)
        return {
          success: true,
          data: {
            daily: [],
            monthly: [{ offlinestore_store_alias: 'PIM', total_entered_202612: '500', ocr_202612: '8' }],
            yearly: [],
          },
        };
      if (c.url === NPS)
        return {
          success: true,
          data: {
            net_promotor_scores_monthly: [
              { offlinestore_store_name: 'Pondok Indah', offlinestore_store_alias: 'PIM', nps_202612: '40' },
            ],
            customer_satisfactions: [{ rating: 'very happy', total_response: '3' }],
          },
        };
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
    const summary = must(app.wrapper.findAll('.ui-table')[0]); // Sales Summary comes first
    const body = summary.findAll('tbody tr');
    expect(body).toHaveLength(10); // page 1 of 12 rows
    const foot = summary.findAll('tfoot tr').map((r) => r.text());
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

  it('loads the period charts and Order Value Distribution with the same Search', async () => {
    const app = await open(PATH);
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    await flushPromises();
    const period = app.requests.find((r) => r.url === PERIOD);
    expect(period?.params).toMatchObject({
      report_type: 'period',
      report_types: ['order', 'nmv', 'aut', 'aov', 'aur'],
      period_type: 'monthly',
      start_date: '2026-12-01',
    });
    expect(app.requests.find((r) => r.url === OVD)?.params).toMatchObject({ report_type: 'aov_distribution' });
    const charts = app.wrapper.findAll('.chart-stub').map((c) => c.text());
    // Order Count defaults to Platform (an online search); OVD to Main Period.
    expect(charts).toContain(
      JSON.stringify({
        x: ['shopee (Dec 2026)'],
        series: ['Order Count (MP) 01/Dec/2026 – 31/Dec/2026', 'Order Count (CP) 01/Nov/2026 – 30/Nov/2026'],
      }),
    );
    expect(charts).toContain(JSON.stringify({ x: ['Dec 2026'], series: ['0 - 100K'] }));
    expect(app.wrapper.text()).toContain('Net Revenue Growth and Achievement');
  });

  it('adds an OVD range, then loads the ranges and the chart again', async () => {
    const app = await open(PATH, {
      ...FULL,
      'b2c-sociolla.sales-operation-dashboard-ovd-matrix': { read: '1', write: '1' },
    });
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    const cog = app.wrapper.find('button[aria-label="Order Value Distribution Matrix"]');
    await cog.trigger('click');
    await flushPromises();
    const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog().textContent).toContain('0 - 100K');
    expect(dialog().textContent).not.toContain('Delete'); // no delete access
    const button = (name: string) =>
      [...dialog().querySelectorAll('button')].find((b) => b.textContent.trim() === name) as HTMLButtonElement;
    button('Add New').click();
    await flushPromises();
    const inputs = [...dialog().querySelectorAll('form input')] as HTMLInputElement[];
    const type = (el: HTMLInputElement | undefined, v: string) => {
      if (!el) throw new Error('input missing');
      el.value = v;
      el.dispatchEvent(new Event('input'));
    };
    type(inputs[0], '100K - 250K');
    type(inputs[1], '250000');
    type(inputs[2], '100001');
    await flushPromises();
    button('Save').click();
    await flushPromises();
    expect(dialog().textContent).toContain('From Value must be less than or equal to To Value.');
    expect(app.requests.some((r) => r.url === MATRIX && r.method === 'post')).toBe(false);

    type(inputs[1], '100001');
    type(inputs[2], '250000');
    await flushPromises();
    const ovdBefore = app.requests.filter((r) => r.url === OVD).length;
    const listBefore = app.requests.filter((r) => r.url === MATRIX && r.method === 'get').length;
    button('Save').click();
    await flushPromises();
    await flushPromises();
    const post = app.requests.find((r) => r.url === MATRIX && r.method === 'post');
    expect(JSON.parse(String(post?.data))).toMatchObject({
      range_type: '100K - 250K',
      from_value: 100001,
      to_value: 250000,
    });
    expect(app.requests.filter((r) => r.url === MATRIX && r.method === 'get').length).toBe(listBefore + 1);
    expect(app.requests.filter((r) => r.url === OVD).length).toBe(ovdBefore + 1);
  });

  it('loads Sales Contribution and Top Sales after Search, and the rest on demand', async () => {
    const app = await open(PATH);
    expect(app.requests.some((r) => r.url === CONTRIB || r.url === TOP)).toBe(false);
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    await flushPromises();
    expect(app.requests.filter((r) => r.url === CONTRIB)).toHaveLength(1);
    expect(app.requests.find((r) => r.url === TOP)?.params).toMatchObject({ group_by: 'brand', is_no_limit: true });
    expect(app.requests.some((r) => r.url === INSIGHT)).toBe(false);
    expect(app.wrapper.text()).toContain('Wardah');

    // Duplicate writes both cards to the URL with legacy's key.
    const duplicate = app.wrapper.findAll('button').find((b) => b.text() === 'Duplicate');
    await duplicate?.trigger('click');
    await flushPromises();
    const cards = JSON.parse(
      String(app.router.currentRoute.value.query['arr_duplicate_sales_contribution']),
    ) as unknown[];
    expect(cards).toHaveLength(2);
    expect(app.wrapper.text()).toContain('Sales Contribution 2');
    expect(app.requests.filter((r) => r.url === CONTRIB)).toHaveLength(1); // shared, not asked again

    // The same Search again asks the server again (each Search has its own cache key).
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    await flushPromises();
    expect(app.requests.filter((r) => r.url === TOP)).toHaveLength(2);
    expect(app.requests.filter((r) => r.url === CONTRIB)).toHaveLength(2);
  });

  it('keeps unsearched form edits when a card writes its state to the URL', async () => {
    const app = await open(PATH);
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    const before = app.router.currentRoute.value.query['value_type'];
    await app.router.replace({
      query: {
        ...app.router.currentRoute.value.query,
        arr_duplicate_sales_contribution:
          '[{"split_element_sales_contribution":"order_customer_gender","split_by_sales_contribution":"main_period","is_pie":true}]',
      },
    });
    await flushPromises();
    await flushPromises();
    expect(app.router.currentRoute.value.query['value_type']).toBe(before);
    // A link's card state is read again only on a new page; this card keeps its element.
    expect(app.requests.some((r) => r.url === INSIGHT)).toBe(false);
  });

  it('asks for a visual insight when a card first shows it', async () => {
    const app = await open(
      `${PATH}?section=sales-operation-dashboard&arr_duplicate_sales_contribution=${encodeURIComponent('[{"split_element_sales_contribution":"order_customer_gender","split_by_sales_contribution":"main_period","is_pie":false}]')}`,
    );
    expect(app.requests.some((r) => r.url === INSIGHT)).toBe(false);
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    await flushPromises();
    expect(app.requests.find((r) => r.url === INSIGHT)?.params).toMatchObject({ split_element: 'gender' });
    expect(app.requests.some((r) => r.url === CONTRIB)).toBe(false); // no card shows it
    // The Search kept the card state in the URL.
    expect(app.router.currentRoute.value.query['arr_duplicate_sales_contribution']).toContain('order_customer_gender');
    expect(app.wrapper.findAll('.chart-stub').map((c) => c.text())).toContain(
      JSON.stringify({ x: ['Female (Dec 2026)'], series: ['Total Order Count (Customer Gender)'] }),
    );
  });
  it('loads Footfall and NPS only for All or an offline business unit', async () => {
    const search = async (app: Awaited<ReturnType<typeof open>>) => {
      await app.wrapper.find('form.sod-filters').trigger('submit');
      await flushPromises();
      await flushPromises();
    };
    const offline = await open(`${PATH}?business_unit=SRI`);
    await search(offline);
    expect(offline.requests.filter((r) => r.url === FOOTFALL)).toHaveLength(1);
    expect(offline.requests.filter((r) => r.url === NPS)).toHaveLength(1); // NPS and Customer Satisfaction share it
    expect(offline.wrapper.text()).toContain('Footfall');
    expect(offline.wrapper.text()).toContain('Pondok Indah (PIM)');
    expect(offline.wrapper.text()).toContain('Very Happy');
    offline.wrapper.unmount();

    const online = await open(`${PATH}?business_unit=SBI`);
    await search(online);
    expect(online.requests.some((r) => r.url === FOOTFALL || r.url === NPS)).toBe(false);
    expect(online.wrapper.text()).toContain('For offline stores only');
  });

  it('hides switched-off widgets, skips their requests and loads one switched on after Search', async () => {
    const app = await open(`${PATH}?business_unit=SRI&arr_active_toggle=sales_summary&arr_active_toggle=nps`);
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    await flushPromises();
    const urls = app.requests.map((r) => r.url);
    expect(urls).toContain(SUMMARY);
    expect(urls).toContain(NPS);
    for (const hidden of [PERIOD, OVD, CONTRIB, TOP, FOOTFALL]) expect(urls).not.toContain(hidden);
    expect(app.wrapper.text()).not.toContain('Top Sales');
    expect(app.router.currentRoute.value.query['arr_active_toggle']).toEqual(['sales_summary', 'nps']);

    await app.wrapper
      .findAll('button')
      .find((b) => b.text().startsWith('Widgets'))
      ?.trigger('click');
    await flushPromises();
    const tile = must(
      [...document.body.querySelectorAll<HTMLButtonElement>('.widgets__tile')].find((b) =>
        b.textContent.includes('Footfall'),
      ),
    );
    expect(tile.getAttribute('aria-pressed')).toBe('false');
    tile.click();
    await flushPromises();
    await flushPromises();
    expect(app.requests.filter((r) => r.url === FOOTFALL)).toHaveLength(1);
    expect(app.router.currentRoute.value.query['arr_active_toggle']).toEqual(['sales_summary', 'footfall', 'nps']);
  });

  it('offers Export only with export-data', async () => {
    const exportButton = (app: Awaited<ReturnType<typeof open>>) =>
      app.wrapper.findAll('button').some((b) => b.text() === 'Export');
    const allowed = await open(PATH);
    await allowed.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    expect(exportButton(allowed)).toBe(true);
    allowed.wrapper.unmount();

    const readOnly = await open(PATH, {
      ...FULL,
      'b2c-sociolla.sales-operation-dashboard': { read: '1' },
    });
    await readOnly.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    expect(exportButton(readOnly)).toBe(false);
  });
  it('searches the loaded Top Sales rows by keyword without asking the server again', async () => {
    const app = await open(PATH);
    await app.wrapper.find('form.sod-filters').trigger('submit');
    await flushPromises();
    await flushPromises();
    const before = app.requests.length;
    const box = app.wrapper.find('input[aria-label="Search Top Sales"]');
    const type = async (value: string) => {
      await box.setValue(value);
      await new Promise((resolve) => setTimeout(resolve, 250)); // the box waits for a pause in typing
      await flushPromises();
    };
    await type('zzz');
    expect(app.wrapper.text()).not.toContain('Wardah');
    expect(app.wrapper.text()).toContain('No rows match “zzz”.');
    await type('internal ward');
    expect(app.wrapper.text()).toContain('Wardah');
    expect(app.requests.length).toBe(before);
  });
});
