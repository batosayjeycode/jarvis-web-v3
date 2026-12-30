// SOCO Dashboard through the real app: route, guard, session, HTTP and query cache. ECharts is replaced by a
// stand-in (jsdom cannot draw it); UiChart's own tests cover the chart.
import { enableAutoUnmount, flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import type { InternalAxiosRequestConfig } from 'axios';
import type * as ExportModuleNs from '@/platform/export';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { sessionNamed } from '../../fixtures/sessions';

type ExportModule = typeof ExportModuleNs;

// Records how the report looked at the moment the PDF was drawn (the PDF look ends as soon as it is saved).
const pdf = vi.hoisted(() => {
  const seen: { classes: string[]; text: string }[] = [];
  const save = vi.fn((el: HTMLElement, _name: string) => {
    seen.push({ classes: [...el.classList], text: el.textContent });
    return Promise.resolve();
  });
  return { save, seen };
});
vi.mock('@/platform/export', async (importOriginal) => ({
  ...(await importOriginal<ExportModule>()),
  saveElementAsPdf: pdf.save,
}));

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

const NOW = new Date('2026-12-28T03:00:00Z');
const PATH = '/soco/dashboard';
const BASE = '/v2/soco/';
const REPORTS = ['newsfeed-report', 'review-report', 'user-alltime-report', 'user-report', 'product-report'];
const ROLE = 'soco.dashboard-widget';

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = Object.fromEntries(
    Object.entries(admin.role_permission).filter(([k]) => k !== ROLE && k !== 'general-config.user-roles'),
  );
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}
const READ_EXPORT = { [ROLE]: { read: '1', 'export-data': '1' } };

const products = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    product_name: `Serum ${String(i + 1)}`,
    total_review_all: String(5000 - i * 10),
    avg_rating_all: String(4.5 - i / 100),
  }));
function body(type: string): unknown {
  switch (type) {
    case 'newsfeed-report':
      return {
        total_article: '1200',
        total_video: '30',
        total_photo: '4',
        total_collection: '0',
        total_vote: '7',
        total_community_article: '800',
        total_non_community_article: '400',
        total_community_video: '10',
        total_non_community_video: '20',
        period_newsfeed: [
          {
            date: 'DECEMBER 2026',
            total_article: '1200',
            total_video: '30',
            total_vote: '7',
            total_photo: '4',
            total_collection: '0',
          },
        ],
      };
    case 'review-report':
      return {
        total_review: '15000',
        total_trusted_review: '9000',
        total_product_reviewed: '2100',
        total_unique_user_reviewing: '7000',
        average_review_per_sku: '7.14',
        period_review: [{ date: 'NOVEMBER 2026', total_trusted_review: '100', total_general_review: '50' }],
      };
    case 'user-alltime-report':
      return {
        total_registered_user_all_time: '2500000',
        total_completed_bp_all_time: '900000',
        review_all_time: '4000000',
      };
    case 'user-report':
      return { total_registered_user: '12000', total_completed_bp: '3000', detail_user: [] };
    case 'product-report':
      return {
        product_by_total: products(25),
        brand_by_total: [{ brand: 'Somethinc', total_review_all: '900', avg_rating_all: '4.6123' }],
        category_by_total: [],
      };
    default:
      return undefined;
  }
}

interface Opts {
  perms?: Record<string, Record<string, string>>;
  fail?: StartOptions['fail'];
  allowExport?: boolean;
}
async function open(path: string, opts: Opts = {}) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? READ_EXPORT),
    respond: (c: InternalAxiosRequestConfig) => {
      if (c.url === '/v2/check-permission') return { success: opts.allowExport ?? true };
      if (c.url === '/v2/b2c/cities')
        return {
          success: true,
          data: [
            { id: 'c1', city: 'Jakarta' },
            { id: 'c2', city: 'Bandung' },
          ],
        };
      if (c.url === '/v2/b2c/provinces') return { success: true, data: [{ id: 'p1', province: 'DKI Jakarta' }] };
      if (c.url === '/v2/user-acquisition-source/list')
        return {
          success: true,
          data: [
            { acquisition_source: 'google_ads' },
            { acquisition_source: 'organic' },
            { acquisition_source: 'organic' },
          ],
        };
      if (c.url?.startsWith(BASE)) return { success: true, data: body(c.url.slice(BASE.length)) };
      return undefined;
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
  });
  await flushPromises();
  await flushPromises();
  const calls = (type?: string) =>
    app.requests.filter((r) => (type ? r.url === BASE + type : (r.url ?? '').startsWith(BASE)));
  return { ...app, calls };
}
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await flushPromises();
};
async function search(w: VueWrapper): Promise<void> {
  await w.find('form.soco-filters').trigger('submit');
  await settle();
}
const section = (w: VueWrapper, title: string): DOMWrapper<Element> =>
  must(
    w.findAll('section.ui-report-card').find((s) => s.find('h2').exists() && s.find('h2').text() === title),
    `section ${title}`,
  );
/** A chart card has no heading of its own: it is found by the chart's caption. */
const chartCard = (w: VueWrapper, caption: string): DOMWrapper<Element> =>
  must(
    w
      .findAll('section.ui-report-card')
      .find((s) => s.find('figcaption').exists() && s.find('figcaption').text() === caption),
    `chart ${caption}`,
  );
const listOf = (s: DOMWrapper<Element>) =>
  s.findAll('.report-list__row').map((r) => [text(r.find('dt').element), text(r.find('dd').element)]);
const chartOf = (s: DOMWrapper<Element>) =>
  JSON.parse(text(must(s.find('.chart-stub').element))) as { x: string[]; series: [string, number[]][] };
const rowsOf = (s: DOMWrapper<Element>) =>
  s.findAll('tbody tr').map((r) => r.findAll('td, th').map((c) => text(c.element)));

describe('ADR-014: reports load only on Search', () => {
  it('opening the page loads the option lists only', async () => {
    const { wrapper, calls, requests } = await open(PATH);
    expect(calls()).toHaveLength(0);
    expect(requests.map((r) => r.url)).toEqual(
      expect.arrayContaining(['/v2/b2c/cities', '/v2/b2c/provinces', '/v2/user-acquisition-source/list']),
    );
    expect(wrapper.text()).toContain('Choose a period and filters, then press Search');
  });

  it('Search sends the legacy parameters to all five reports once and keeps them in the URL', async () => {
    const { wrapper, router, calls } = await open(PATH);
    await search(wrapper);
    expect(calls().map((c) => c.url)).toEqual(REPORTS.map((r) => BASE + r));
    for (const c of calls()) {
      expect(c.params).toEqual({ start_date: '2026-12-01', end_date: '2026-12-28', area: 'city', country_code: 'id' });
    }
    expect(router.currentRoute.value.query).toEqual({
      country_code: 'id',
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      area: 'city',
    });
  });

  it('a legacy link with cities and sources refills the form and sends the ids', async () => {
    const city = encodeURIComponent(JSON.stringify([{ id: 'c2', city: 'Bandung', city_view: 'Bandung (Kota)' }]));
    const { wrapper, calls } = await open(
      `${PATH}?start_date=2026-11-01&end_date=2026-11-02&area=city&city=${city}&registration_funnel=organic&registration_funnel=google_ads`,
    );
    expect(calls()).toHaveLength(0);
    await search(wrapper);
    expect(must(calls('user-report')[0]).params).toEqual({
      start_date: '2026-11-01',
      end_date: '2026-11-02',
      area: 'city',
      city: ['c2'],
      registration_funnel: ['organic', 'google_ads'],
      country_code: 'id',
    });
    expect(wrapper.find('.ui-results-summary__heading').text()).toBe('Showing results for');
    const applied = wrapper.findAll('.ui-results-summary__item').map((d) => [d.find('dt').text(), d.find('dd').text()]);
    expect(applied).toEqual([
      ['Period', '01/Nov/2026 – 02/Nov/2026'],
      ['Acquisition Source', 'Organic, Google Ads'],
      ['City', 'Bandung'],
    ]);
  });

  it('edited filters show the stale notice and request nothing', async () => {
    const { wrapper, calls } = await open(PATH);
    await search(wrapper);
    const province = encodeURIComponent(JSON.stringify([{ id: 'p1', province: 'DKI Jakarta' }]));
    await wrapper.vm.$router.replace(
      `${PATH}?start_date=2026-12-01&end_date=2026-12-28&area=province&province=${province}`,
    );
    await settle();
    expect(calls()).toHaveLength(5);
    expect(wrapper.find('.ui-stale-notice').exists()).toBe(true);
  });
});

describe('Reports', () => {
  it('lists every total with legacy labels and units', async () => {
    const { wrapper } = await open(PATH);
    await search(wrapper);
    expect(listOf(section(wrapper, 'All Time Users Report'))).toEqual([
      ['Total Registered Users', '2.500.000 User(s)'],
      ['Total Completed Beauty Profile', '900.000 User(s)'],
      ['Total Review', '4.000.000 Review(s)'],
    ]);
    expect(listOf(section(wrapper, 'Users Report'))).toEqual([
      ['Total Registered User', '12.000 User(s)'],
      ['Total Completed Beauty Profile', '3.000 User(s)'],
    ]);
    expect(listOf(section(wrapper, 'Newsfeed Report'))).toEqual([
      ['Total Article Posted', '1.200 Article'],
      ['Total Video Posted', '30 Video'],
      ['Total Photo Uploaded', '4 Photo'],
      ['Total Collection Created', '0 Collection'],
      ['Total Polling Created', '7 Polling'],
      ['Article From Community', '800 Article'],
      ['Article From Non Community', '400 Article'],
      ['Video From Community', '10 Video'],
      ['Video From Non Community', '20 Video'],
    ]);
    expect(listOf(section(wrapper, 'Review Report'))).toEqual([
      ['Total Review', '15.000 Reviews'],
      ['Total Trusted Review', '9.000 Reviews'],
      ['Total Product Reviewed', '2.100 Products'],
      ['Total Unique User Reviewing', '7.000 User(s)'],
      ['Average Review Per Sku', '7.14 Reviews'],
    ]);
  });

  it('charts show every month of the searched period, 0 where the API sent no row', async () => {
    const { wrapper } = await open(`${PATH}?start_date=2026-11-15&end_date=2026-12-28&area=city`);
    await search(wrapper);
    expect(chartOf(chartCard(wrapper, 'General & Trusted Review'))).toEqual({
      x: ['Nov 2026', 'Dec 2026'],
      series: [
        ['Trusted Review', [100, 0]],
        ['General Review', [50, 0]],
      ],
    });
    expect(chartOf(chartCard(wrapper, 'NewsFeed')).series.map((s) => s[0])).toEqual([
      'Articles',
      'Video',
      'Vote',
      'Photo Tagging',
      'Collection',
    ]);
    expect(chartOf(chartCard(wrapper, 'User Registered & Completed Beauty Profile')).series).toEqual([
      ['Total Registered', [0, 0]],
      ['Total Completed Bp', [0, 0]],
    ]);
  });

  it('one failed report shows its own error and Try again; the others still show', async () => {
    let failing = true;
    const { wrapper, calls } = await open(PATH, {
      fail: (c) => (failing && c.url === `${BASE}review-report` ? 500 : undefined),
    });
    await search(wrapper);
    const review = section(wrapper, 'Review Report');
    expect(review.find('.report-list').exists()).toBe(false);
    expect(section(wrapper, 'Newsfeed Report').find('.report-list').exists()).toBe(true);
    failing = false;
    await must(review.findAll('button').find((b) => b.text() === 'Try again')).trigger('click');
    await settle();
    expect(calls('review-report')).toHaveLength(2);
    expect(calls('newsfeed-report')).toHaveLength(1);
    expect(section(wrapper, 'Review Report').find('.report-list').exists()).toBe(true);
  });
});

describe('Top tables', () => {
  it('rank in the API order, 10 a page, legacy number formats; sort and paging are local', async () => {
    const { wrapper, calls } = await open(PATH);
    await search(wrapper);
    const product = section(wrapper, 'Top Product By Review');
    expect(product.findAll('thead th').map((c) => text(c.element))).toEqual([
      'Rank',
      'Product Name',
      'Total Review',
      'Average Rating',
    ]);
    expect(rowsOf(product)).toHaveLength(10);
    expect(rowsOf(product)[0]).toEqual(['1', 'Serum 1', '5.000', '4,50']);
    expect(rowsOf(section(wrapper, 'Top Brand By Review'))).toEqual([['1', 'Somethinc', '900', '4,61']]);
    expect(section(wrapper, 'Top Category By Review').text()).toContain('No reviews in this period.');
    await must(product.findAll('thead button').find((b) => b.text().startsWith('Total Review'))).trigger('click');
    await settle();
    expect(rowsOf(section(wrapper, 'Top Product By Review'))[0]?.[1]).toBe('Serum 25');
    expect(calls('product-report')).toHaveLength(1);
  });
});

describe('PDF and permissions', () => {
  it('PDF re-checks export-data, then downloads soco_dashboard.pdf of the report area (legacy)', async () => {
    pdf.save.mockClear();
    const { wrapper, requests } = await open(PATH);
    await search(wrapper);
    await must(wrapper.findAll('button').find((b) => b.text() === 'PDF')).trigger('click');
    await vi.waitFor(() => {
      expect(pdf.save).toHaveBeenCalledTimes(1);
    });
    expect(requests.find((r) => r.url === '/v2/check-permission')?.params).toMatchObject({
      permission: ROLE,
      action: 'export-data',
    });
    const [element, name] = must(pdf.save.mock.calls[0]);
    expect(name).toBe('soco_dashboard');
    // The PDF shows the report area in its PDF look: the Jarvis link and generation time join, the pagers leave.
    const drawn = must(pdf.seen.at(-1));
    expect(drawn.classes).toEqual(expect.arrayContaining(['soco-dashboard__report', 'jv-pdf']));
    expect(drawn.text).toContain('Jarvis link: ');
    expect(drawn.text).toContain('Data generated on ');
    await settle();
    expect(element.classList.contains('jv-pdf')).toBe(false);
  });

  it('a PDF that fails says so and can be tried again', async () => {
    pdf.save.mockClear();
    pdf.save.mockRejectedValueOnce(new Error('The PDF tool could not be loaded.'));
    const { wrapper, session } = await open(PATH);
    const toast = vi.spyOn(session, 'toastError');
    await search(wrapper);
    const button = must(wrapper.findAll('button').find((b) => b.text() === 'PDF'));
    await button.trigger('click');
    await vi.waitFor(() => {
      expect(toast).toHaveBeenCalledWith('The PDF could not be created. Please try again.');
    });
    await settle();
    await button.trigger('click');
    await vi.waitFor(() => {
      expect(pdf.save).toHaveBeenCalledTimes(2);
    });
  });

  it('a revoked export right stops the PDF with a message', async () => {
    pdf.save.mockClear();
    const { wrapper, session } = await open(PATH, { allowExport: false });
    const toast = vi.spyOn(session, 'toastError');
    await search(wrapper);
    await must(wrapper.findAll('button').find((b) => b.text() === 'PDF')).trigger('click');
    await settle();
    expect(pdf.save).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('You no longer have permission to export this data.');
  });

  it('read only: no PDF button and no Config Permission link', async () => {
    const { wrapper } = await open(PATH, { perms: { [ROLE]: { read: '1' } } });
    expect(wrapper.findAll('button').some((b) => b.text() === 'PDF')).toBe(false);
    expect(wrapper.text()).not.toContain('Config Permission');
  });
});
