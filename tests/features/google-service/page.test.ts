// Google Service through the real app: route, guard, session, HTTP and query cache. ECharts is replaced by a
// stand-in (jsdom cannot draw it); UiChart's own tests cover the chart.
import { enableAutoUnmount, flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import type { InternalAxiosRequestConfig } from 'axios';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { confirmExport, isExportRequest, queuedExport, trayText } from '../../helpers/export-dialog';
import { sessionNamed } from '../../fixtures/sessions';

vi.mock('@/ui/chart/echarts', () => ({
  default: defineComponent({
    props: { option: { type: Object, required: true } },
    setup: (props) => () => {
      const o = props.option as { series: { name: string; data: unknown[] }[]; xAxis: { data: string[] } };
      return h(
        'div',
        { class: 'chart-stub' },
        JSON.stringify({ x: o.xAxis.data, series: o.series.map((s) => [s.name, s.data]) }),
      );
    },
  }),
}));

enableAutoUnmount(afterEach);

const NOW = new Date('2026-12-28T03:00:00Z'); // 10:00 in Jakarta
const PATH = '/google-service';
const GA = '/digital-marketings/google-analytics/';
const PROPERTIES = [
  { id: '111', name: 'Sociolla Web' },
  { id: '222', name: 'Lilla' },
];
const ALL_TABS = {
  'digital-marketing.data-generator': { generate: '1', 'export-data': '1' },
  'digital-marketing.audience-overview': { read: '1' },
  'digital-marketing.ecommerce-overview': { read: '1' },
  'digital-marketing.influencer-perf': { read: '1', 'export-data': '1' },
};

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = Object.fromEntries(
    Object.entries(admin.role_permission).filter(
      ([k]) => !k.startsWith('digital-marketing.') && k !== 'general-config.user-roles',
    ),
  );
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}

const traffic = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    source_medium: i % 2 ? `google / cpc ${String(i)}` : `instagram / social ${String(i)}`,
    campaign: `promo-${String(i)}`,
    users: String(100 + i),
    new_users: String(10 + i),
    transactions: String(i),
    revenue: String(1000 * i),
  }));
const pages = (n: number, skip = 0) =>
  Array.from({ length: n }, (_, i) => ({
    url: `/p/${String(skip + i)}`,
    pagetitle: `Page ${String(skip + i)}`,
    pageviews: String(5000 - skip - i),
  }));
const METADATA = {
  dimensions: [
    { key: 'date', value: 'Date', category: 'Time', description: 'The date' },
    { key: 'city', value: 'City', category: 'Geography', description: 'The city' },
    { key: 'itemName', value: 'Item name', category: 'Ecommerce', description: 'Item' },
  ],
  metrics: [
    { key: 'activeUsers', value: 'Active users', category: 'User', description: 'Users', type: 'TYPE_INTEGER' },
    { key: 'bounceRate', value: 'Bounce rate', category: 'Session', description: 'Bounce', type: 'TYPE_FLOAT' },
  ],
};
const SAVED = [
  {
    _id: 'm1',
    id: 7,
    name: 'Daily users',
    property_id: '111',
    dimensions: ['date', 'gone'],
    metrics: ['activeUsers'],
    keywords: 'serum',
    start_date: '2026-11-30T17:00:00.000Z',
    end_date: '2026-12-09T17:00:00.000Z',
  },
  {
    _id: 'm2',
    id: 3,
    name: 'Old UA',
    view_id: '9',
    dimensions: ['ga:date'],
    metrics: ['ga:users'],
    start_date: '2020-01-01T00:00:00.000Z',
    end_date: '2020-01-02T00:00:00.000Z',
  },
];

interface Opts {
  perms?: Record<string, Record<string, string>>;
  trafficRows?: number;
  mostVisited?: number;
  incompatible?: { dimensions?: string[]; metrics?: string[]; compatible?: boolean };
  fail?: StartOptions['fail'];
  strategy?: StartOptions['loadingStrategy'];
  /** Holds the matching requests until the promise settles (to see a loading state). */
  hold?: (c: InternalAxiosRequestConfig) => Promise<void> | undefined;
}
async function open(path: string, opts: Opts = {}) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const saved = [...SAVED];
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? ALL_TABS),
    respond: (c: InternalAxiosRequestConfig) => {
      const body = answer(c);
      const hold = opts.hold?.(c);
      return hold ? hold.then(() => body) : body;
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
    ...(opts.strategy ? { loadingStrategy: opts.strategy } : {}),
  });
  function answer(c: InternalAxiosRequestConfig): unknown {
    const p = (c.params ?? {}) as Record<string, unknown>;
    if (isExportRequest(c)) return queuedExport('Report.csv');
    if (c.url === '/v2/check-permission') return { success: true };
    if (c.url === `${GA}properties`) return { success: true, data: PROPERTIES };
    if (c.url === '/analytics/influencer-list/')
      return { success: true, data: { data: traffic(opts.trafficRows ?? 12) } };
    if (c.url === '/analytics/internal-promotion-views')
      return {
        success: true,
        data: [
          { date: '20261201', internalPromotionViews: '40' },
          { date: '20261202', internalPromotionViews: '60' },
        ],
      };
    if (c.url === '/analytics/internal-promotion-list')
      return {
        success: true,
        data: {
          data: [
            {
              internal_promotion_name: 'Banner A',
              views: '200',
              clicks: '10',
              ctr: '5',
              items_purchased: '3',
              transaction_revenue: '300000',
            },
            {
              internal_promotion_name: 'Banner B',
              views: '100',
              clicks: '20',
              ctr: '20',
              items_purchased: '1',
              transaction_revenue: '100000',
            },
          ],
        },
      };
    if (c.url === `${GA}visitors-pageviews`)
      return { success: true, data: [{ date: '20261201', pageviews: '90', visitors: '30' }] };
    if (c.url === `${GA}most-visited-pages`) {
      const total = opts.mostVisited ?? 3;
      const skip = Number(p.skip ?? 0);
      const limit = Number(p.limit ?? 10);
      return {
        success: true,
        data: { data: pages(Math.max(0, Math.min(limit, total - skip)), skip), recordsTotal: total },
      };
    }
    if (c.url === `${GA}top-browsers`)
      return {
        success: true,
        data: {
          data: [
            { browser: 'Safari', sessions: '5' },
            { browser: 'Chrome', sessions: '50' },
          ],
          recordsTotal: 2,
        },
      };
    if (c.url === `${GA}top-operating-systems`)
      return { success: true, data: { data: [{ operating_system: 'iOS', sessions: '7' }], recordsTotal: 1 } };
    if (c.url === `${GA}top-mobile-devices`)
      return {
        success: true,
        data: { data: [{ brand: 'Apple', model: 'iPhone', info: 'Apple iPhone', sessions: '9' }], recordsTotal: 1 },
      };
    if (c.url === `${GA}metadata`) return { success: true, data: METADATA };
    if (c.url === `${GA}compatibility`) {
      const inc = opts.incompatible ?? {};
      return {
        success: true,
        data: {
          is_compatible: inc.compatible ?? true,
          incompatible_dimensions: inc.dimensions ?? [],
          incompatible_metrics: inc.metrics ?? [],
        },
      };
    }
    if (c.url === `${GA}data-generator`)
      return {
        success: true,
        data: {
          data: [
            { date: '20261201', activeUsers: '1234', bounceRate: '0.5123' },
            { date: '20261202', activeUsers: '99', bounceRate: '0.25' },
          ],
          recordsTotal: 2,
        },
      };
    if (c.url === '/saved-query' && c.method === 'get') return { success: true, data: saved };
    if (c.url === '/saved-query' && c.method === 'post') return { success: true, data: {} };
    if (c.url?.startsWith('/saved-query/') && c.method === 'delete') {
      const id = c.url.split('/').pop();
      saved.splice(
        saved.findIndex((q) => q._id === id),
        1,
      );
      return { success: true };
    }
    return undefined;
  }
  await flushPromises();
  await flushPromises();
  const calls = (url: string) => app.requests.filter((r) => r.url === url && !isExportRequest(r));
  return { ...app, calls };
}
afterEach(() => {
  vi.useRealTimers();
});

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await flushPromises();
};
const button = (w: VueWrapper, label: string): DOMWrapper<HTMLButtonElement> =>
  must(
    w.findAll('button').find((b) => b.text().trim() === label),
    `button ${label}`,
  );
async function press(w: VueWrapper, label: string): Promise<void> {
  if (label === 'Search' || label === 'Generate') {
    const form = must(
      w.findAll('form.ga-form').find((f) => f.isVisible() && f.text().includes(label)),
      `form with ${label}`,
    );
    await form.trigger('submit');
  } else await button(w, label).trigger('click');
  await settle();
}
const tabs = (w: VueWrapper): string[] => w.findAll('[role="tab"]').map((t) => t.text());
const tableIn = (w: VueWrapper | DOMWrapper<Element>, caption: string): DOMWrapper<Element> =>
  must(
    w.findAll('table').find((t) => text(t.find('caption').element) === caption),
    `table ${caption}`,
  );
const rowsOf = (t: DOMWrapper<Element>) =>
  t.findAll('tbody tr').map((r) => r.findAll('td, th').map((c) => text(c.element)));
const footOf = (t: DOMWrapper<Element>) =>
  t.findAll('tfoot tr').map((r) => r.findAll('td, th').map((c) => text(c.element)));
const heads = (t: DOMWrapper<Element>) => t.findAll('thead th').map((c) => text(c.element));
const checkbox = (w: VueWrapper, label: string): DOMWrapper<HTMLInputElement> =>
  must(
    w.findAll('label.ui-checkbox').find((l) => text(l.element) === label),
    `checkbox ${label}`,
  ).find<HTMLInputElement>('input');

const PROP = encodeURIComponent(JSON.stringify({ id: '111', name: 'Sociolla Web' }));

describe('Google Service: tabs and permissions', () => {
  it('shows the tabs the user may open, Data Generator first; opening loads only the property list', async () => {
    const { wrapper, requests } = await open(PATH);
    expect(tabs(wrapper)).toEqual([
      'Data Generator',
      'Audience Overview',
      'Ecommerce Overview',
      'User Traffic',
      'Data Preview',
      'Saved Query',
    ]);
    expect(wrapper.find('h1').text()).toBe('Google Service');
    const urls = requests.map((r) => r.url);
    expect(urls).toContain(`${GA}properties`);
    expect(urls.filter((u) => u?.includes('data-generator') || u?.includes('/analytics/'))).toEqual([]);
  });

  it('a section opens its tab; a tab without permission falls back to the first permitted one', async () => {
    const a = await open(`${PATH}?section=influencer-performance`);
    expect(a.wrapper.find('[role="tab"][data-state="active"]').text()).toBe('User Traffic');
    a.wrapper.unmount();
    const b = await open(`${PATH}?section=influencer-performance`, {
      perms: { 'digital-marketing.audience-overview': { read: '1' } },
    });
    expect(tabs(b.wrapper)).toEqual(['Audience Overview']);
    expect(b.wrapper.text()).toContain('Choose a period and property, then press Generate');
  });

  it('switching tab writes only the section (each tab opens in its default state)', async () => {
    const { wrapper, router } = await open(
      `${PATH}?section=audience-overview&start_date=2026-11-01&end_date=2026-11-02`,
    );
    await must(wrapper.findAll('[role="tab"]').find((t) => t.text() === 'Ecommerce Overview')).trigger('mousedown');
    await settle();
    expect(router.currentRoute.value.query).toEqual({ country_code: 'id', section: 'ecommerce-overview' });
  });
});

describe('User Traffic', () => {
  const URL = `${PATH}?section=influencer-performance`;

  it('Search sends the legacy parameters once (first property by default) and keeps them in the URL', async () => {
    const { wrapper, router, calls } = await open(URL);
    await wrapper.findAll('form.ga-form input').at(-2)?.setValue(' google ');
    await press(wrapper, 'Search');
    expect(calls('/analytics/influencer-list/')).toHaveLength(1);
    expect(must(calls('/analytics/influencer-list/')[0]).params).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      property_id: '111',
      source_keywords: 'google',
      is_load_all: 1,
      country_code: 'id',
    });
    expect(router.currentRoute.value.query).toEqual({
      country_code: 'id',
      section: 'influencer-performance',
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      property_id: JSON.stringify({ id: '111', name: 'Sociolla Web' }),
      source_keywords: 'google',
    });
  });

  it('shows DE-12376 columns, 10 rows a page, Subtotal (page) and Grand Total (all) without Unique User', async () => {
    const { wrapper } = await open(`${URL}&property_id=${PROP}`);
    await press(wrapper, 'Search');
    const table = tableIn(wrapper, 'User Traffic');
    expect(heads(table)).toEqual([
      'Source / Medium',
      'Campaign',
      'Unique User',
      'New Users',
      'Order Count',
      'Order Value',
    ]);
    expect(rowsOf(table)).toHaveLength(10);
    expect(rowsOf(table)[1]).toEqual(['google / cpc 1', 'promo-1', '101', '11', '1', '1.000']);
    expect(footOf(table)).toEqual([
      ['Subtotal', '', '', '145', '45', '45.000'],
      ['Grand Total', '', '', '186', '66', '66.000'],
    ]);
  });

  it('marks the searched keywords in their columns', async () => {
    const { wrapper } = await open(`${URL}&property_id=${PROP}&campaign_keywords=promo-1`);
    await press(wrapper, 'Search');
    const marks = tableIn(wrapper, 'User Traffic')
      .findAll('mark')
      .map((m) => m.text());
    expect(marks).toContain('promo-1');
  });

  it('Export queues the legacy background CSV with the searched filters and the sort, no paging', async () => {
    const { wrapper, requests } = await open(`${URL}&property_id=${PROP}`);
    await press(wrapper, 'Search');
    await must(
      tableIn(wrapper, 'User Traffic')
        .findAll('thead button')
        .find((b) => b.text().startsWith('Order Value')),
    ).trigger('click');
    await press(wrapper, 'Export');
    await confirmExport();
    await settle();
    expect(must(requests.find(isExportRequest)).params).toMatchObject({
      start_date: '2026-12-01',
      property_id: '111',
      order_by: 'revenue',
      order_by_type: 'ASC',
      is_export_csv: 1,
      fname: 'User Traffic',
      send_to_worker: true,
    });
    expect(must(requests.find(isExportRequest)).params).not.toHaveProperty('is_load_all');
    expect(trayText(wrapper)).toContain('User Traffic.csv');
  });
});

describe('Ecommerce Overview', () => {
  const URL = `${PATH}?section=ecommerce-overview&property_id=${PROP}`;

  it('Generate runs both reports; the chart reads DD-MMM-YYYY; CTR is shown with decimals and its totals re-derived', async () => {
    const { wrapper, calls } = await open(URL);
    await press(wrapper, 'Generate');
    expect(must(calls('/analytics/internal-promotion-list')[0]).params).toMatchObject({
      is_load_all: 1,
      property_id: '111',
    });
    expect(must(calls('/analytics/internal-promotion-views')[0]).params).not.toHaveProperty('is_load_all');
    const chart = JSON.parse(text(must(wrapper.find('.chart-stub').element))) as {
      x: string[];
      series: [string, number[]][];
    };
    expect(chart).toEqual({ x: ['01-Dec-2026', '02-Dec-2026'], series: [['Internal Promotion Views', [40, 60]]] });
    const table = tableIn(wrapper, 'Internal Promotion List');
    expect(rowsOf(table)[0]).toEqual(['Banner A', '200', '10', '5,00', '3', '300.000']);
    // CTR total = 30 clicks / 300 views × 100 = 10, never 5 + 20.
    expect(footOf(table)).toEqual([
      ['Subtotal', '300', '30', '10,00', '4', '400.000'],
      ['Grand Total', '300', '30', '10,00', '4', '400.000'],
    ]);
  });

  it('a failed list shows its own error while the chart still shows', async () => {
    const { wrapper } = await open(URL, {
      fail: (c) => (c.url === '/analytics/internal-promotion-list' ? 500 : undefined),
    });
    await press(wrapper, 'Generate');
    expect(wrapper.find('.chart-stub').exists()).toBe(true);
    expect(wrapper.find('table').exists()).toBe(false);
    expect(button(wrapper, 'Try again').exists()).toBe(true);
  });
});

describe('Audience Overview', () => {
  const URL = `${PATH}?section=audience-overview&property_id=${PROP}`;

  it('Generate loads the chart, Most Visited Pages in a pageviews order and the three load-all reports', async () => {
    const { wrapper, calls } = await open(URL);
    await press(wrapper, 'Generate');
    expect(must(calls(`${GA}most-visited-pages`)[0]).params).toMatchObject({
      skip: 0,
      limit: 10000,
      order_by: 'pageviews',
      order_by_type: 'desc',
    });
    for (const r of ['top-browsers', 'top-operating-systems', 'top-mobile-devices']) {
      expect(must(calls(`${GA}${r}`)[0]).params).toMatchObject({ is_load_all: 1 });
    }
    const browsers = tableIn(wrapper, 'Most Browsers Used');
    expect(heads(browsers)).toEqual(['Browser', 'Unique Session']);
    expect(rowsOf(browsers).map((r) => r[0])).toEqual(['Chrome', 'Safari']); // by sessions, highest first
    expect(heads(tableIn(wrapper, 'Most Mobile Device Used'))).toEqual(['Brand', 'Model', 'Info', 'Unique Session']);
    expect(heads(tableIn(wrapper, 'Most Visited Pages'))).toEqual(['Url', 'Pagetitle', 'Pageviews']);
    expect(text(must(wrapper.find('.chart-stub').element))).toContain('PageViews');
  });

  it('Most Visited Pages beyond one window loads the next window for a later page, and sorts on the server', async () => {
    const { wrapper, calls } = await open(URL, { mostVisited: 25, strategy: { chunkSize: 10 } });
    await press(wrapper, 'Generate');
    const table = () => tableIn(wrapper, 'Most Visited Pages');
    expect(rowsOf(table())).toHaveLength(10);
    await must(
      table()
        .findAll('thead button')
        .find((b) => b.text().startsWith('Url')),
    ).trigger('click');
    await settle();
    expect(calls(`${GA}most-visited-pages`).map((c) => (c.params as Record<string, unknown>).order_by)).toEqual([
      'pageviews',
      'url',
    ]);
  });
});

describe('Data Generator', () => {
  const URL = `${PATH}?property_id=${PROP}`;

  it('lists the property fields by category; ticking re-checks compatibility and greys out what no longer fits', async () => {
    const { wrapper, calls } = await open(URL, { incompatible: { dimensions: ['itemName'] } });
    expect(must(calls(`${GA}metadata`)[0]).params).toMatchObject({ property_id: '111' });
    expect(wrapper.findAll('.ga-picker__category').map((c) => c.text())).toEqual([
      'Ecommerce',
      'Geography',
      'Time',
      'Session',
      'User',
    ]);
    await checkbox(wrapper, 'Date').setValue(true);
    await settle();
    expect(must(calls(`${GA}compatibility`).at(-1)).params).toMatchObject({
      property_id: '111',
      dimensions: ['date'],
      metrics: [],
    });
    expect(checkbox(wrapper, 'Item name').element.disabled).toBe(true);
    expect(wrapper.text()).toContain('Dimensions - Active');
  });

  it('Generate needs a metric and a dimension, then sends the legacy request and URL', async () => {
    const { wrapper, router, calls, session } = await open(URL);
    const toast = vi.spyOn(session, 'toastError');
    await checkbox(wrapper, 'Date').setValue(true);
    await press(wrapper, 'Generate');
    expect(toast).toHaveBeenCalledWith('Select at least 1 metric');
    await checkbox(wrapper, 'Active users').setValue(true);
    await checkbox(wrapper, 'Bounce rate').setValue(true);
    await press(wrapper, 'Generate');
    expect(calls(`${GA}data-generator`)).toHaveLength(1);
    expect(must(calls(`${GA}data-generator`)[0]).params).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      property_id: '111',
      dimensions: ['date'],
      metrics: ['activeUsers', 'bounceRate'],
      is_load_all: 1,
      country_code: 'id',
    });
    expect(router.currentRoute.value.query).toMatchObject({
      dimensions: JSON.stringify(['date']),
      metrics: JSON.stringify(['activeUsers', 'bounceRate']),
    });
    const table = tableIn(wrapper, 'Data analytics');
    // Metrics follow the metadata's category order (legacy formatTableStructure): Session before User.
    expect(heads(table)).toEqual(['Date', 'Bounce Rate', 'Active Users']);
    expect(rowsOf(table)[0]).toEqual(['20261201', '0.5123', '1.234']);
  });

  it('a link with fields ticks them once the metadata is in; Save Query stores the generated query', async () => {
    const link = `${URL}&dimensions=${encodeURIComponent('["date"]')}&metrics=${encodeURIComponent('["activeUsers"]')}&keywords=serum`;
    const { wrapper, requests } = await open(link);
    expect(checkbox(wrapper, 'Date').element.checked).toBe(true);
    await press(wrapper, 'Generate');
    await press(wrapper, 'Save query');
    const dialog = must(document.querySelector('.jv-modal'));
    const input = must(dialog.querySelector('input'));
    input.value = 'Daily users';
    input.dispatchEvent(new Event('input'));
    must([...dialog.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save')).click();
    await settle();
    const post = must(requests.find((r) => r.url === '/saved-query' && r.method === 'post'));
    expect(JSON.parse(String(post.data))).toMatchObject({
      name: 'Daily users',
      start_date: '2026-11-30T17:00:00.000Z',
      end_date: '2026-12-27T17:00:00.000Z',
      property_id: '111',
      dimensions: ['date'],
      metrics: ['activeUsers'],
      keywords: 'serum',
      source: 'analytics',
    });
  });

  it('Export queues the background CSV of the generated report', async () => {
    const link = `${URL}&dimensions=${encodeURIComponent('["date"]')}&metrics=${encodeURIComponent('["activeUsers"]')}`;
    const { wrapper, requests } = await open(link);
    await press(wrapper, 'Generate');
    await press(wrapper, 'Export');
    await confirmExport();
    await settle();
    expect(must(requests.find(isExportRequest)).params).toMatchObject({
      property_id: '111',
      dimensions: ['date'],
      metrics: ['activeUsers'],
      is_export_csv: 1,
      fname: 'Data analytics',
    });
  });
});

describe('Data Generator: Saved Query', () => {
  const URL = `${PATH}?section=saved-query`;

  it('Search lists the saved queries of the property inside the Period (Jakarta days)', async () => {
    const { wrapper, calls } = await open(URL);
    expect(wrapper.find('[role="tab"][data-state="active"]').text()).toBe('Data Generator');
    await press(wrapper, 'Search');
    const params = must(calls('/saved-query')[0]).params as Record<string, unknown>;
    expect(params.is_load_all).toBe(1);
    expect(JSON.parse(String(params.filter))).toEqual({
      start_date: { $gte: '2026-11-30T17:00:00.000Z' },
      end_date: { $lte: '2026-12-28T16:59:59.999Z' },
      property_id: '111',
    });
    const table = tableIn(wrapper, 'Saved queries');
    expect(rowsOf(table)[0]?.slice(0, 11)).toEqual([
      '7',
      'Daily users',
      '-',
      '-',
      '111',
      'Sociolla Web',
      'date, gone',
      'serum',
      'activeUsers',
      '01/Dec/2026',
      '10/Dec/2026',
    ]);
  });

  it('Delete asks first, then lists again without it', async () => {
    const { wrapper, requests } = await open(URL);
    await press(wrapper, 'Search');
    await must(
      tableIn(wrapper, 'Saved queries')
        .findAll('button')
        .find((b) => b.text() === 'Delete'),
    ).trigger('click');
    await settle();
    const dialog = must(document.querySelector('[role="alertdialog"], .jv-modal'));
    must([...dialog.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Delete')).click();
    await settle();
    expect(requests.some((r) => r.method === 'delete' && r.url === '/saved-query/m1')).toBe(true);
    expect(rowsOf(tableIn(wrapper, 'Saved queries'))).toHaveLength(1);
  });

  it('Apply Search opens Data Preview with the saved query, skips fields GA4 no longer has, and generates it', async () => {
    const { wrapper, router, calls, session } = await open(URL);
    const ok = vi.spyOn(session, 'toastSuccess');
    await press(wrapper, 'Search');
    await must(
      tableIn(wrapper, 'Saved queries')
        .findAll('button')
        .find((b) => b.text() === 'Apply Search'),
    ).trigger('click');
    await settle();
    expect(router.currentRoute.value.query.section).toBeUndefined();
    expect(ok).toHaveBeenCalledWith('1 saved field(s) no longer exist in GA4 and were skipped');
    expect(must(calls(`${GA}data-generator`)[0]).params).toMatchObject({
      start_date: '2026-12-01',
      end_date: '2026-12-10',
      property_id: '111',
      dimensions: ['date'],
      metrics: ['activeUsers'],
      keywords: 'serum',
    });
    expect(tableIn(wrapper, 'Data analytics').exists()).toBe(true);
  });

  it('Apply Search shows loading on the clicked row only; the other rows and Delete stay as they are', async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const { wrapper } = await open(URL, { hold: (c) => (c.url === `${GA}metadata` ? gate : undefined) });
    await press(wrapper, 'Search');
    const actions = () =>
      tableIn(wrapper, 'Saved queries')
        .findAll('tbody tr')
        .map((r) => r.findAll('button').map((b) => `${b.text()}:${b.attributes('aria-busy') ?? ''}`));
    await must(
      tableIn(wrapper, 'Saved queries')
        .findAll('button')
        .find((b) => b.text() === 'Apply Search'),
    ).trigger('click');
    await settle();
    expect(actions()).toEqual([
      ['Apply Search:true', 'Delete:'],
      ['Apply Search:', 'Delete:'],
    ]);
    release();
    await settle();
  });

  it('Delete shows loading on its own row and in the dialog only, while it runs', async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const { wrapper, requests } = await open(URL, {
      hold: (c) => (c.method === 'delete' ? gate : undefined),
    });
    await press(wrapper, 'Search');
    const rows = () => tableIn(wrapper, 'Saved queries').findAll('tbody tr');
    await must(
      must(rows()[1])
        .findAll('button')
        .find((b) => b.text() === 'Delete'),
    ).trigger('click');
    await settle();
    const dialog = must(document.querySelector('[role="alertdialog"], .jv-modal'));
    must([...dialog.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Delete')).click();
    await settle();
    const busy = rows().map((r) => r.findAll('button').map((b) => b.attributes('aria-busy') ?? ''));
    expect(busy).toEqual([
      ['', ''],
      ['', 'true'],
    ]);
    expect(
      must([...dialog.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Delete')).getAttribute(
        'aria-busy',
      ),
    ).toBe('true');
    release();
    await settle();
    expect(requests.some((r) => r.method === 'delete' && r.url === '/saved-query/m2')).toBe(true);
    expect(rows()).toHaveLength(1);
    expect(
      rows()[0]
        ?.findAll('button')
        .map((b) => b.attributes('aria-busy') ?? ''),
    ).toEqual(['', '']);
  });

  it('a Universal Analytics query cannot be applied', async () => {
    const { wrapper, session } = await open(URL);
    const toast = vi.spyOn(session, 'toastError');
    await press(wrapper, 'Search');
    const applies = tableIn(wrapper, 'Saved queries')
      .findAll('button')
      .filter((b) => b.text() === 'Apply Search');
    await must(applies[1]).trigger('click');
    await settle();
    expect(toast).toHaveBeenCalledWith(
      "This saved query was made for Universal Analytics and can't be applied in GA4, please delete it",
    );
  });
});
