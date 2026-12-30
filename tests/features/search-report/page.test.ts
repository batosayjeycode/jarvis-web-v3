// All Sociolla > Search Report through the real app: route, guard, session, HTTP and query cache. ECharts is
// replaced by a stand-in (jsdom cannot draw it); UiChart's own tests cover the chart.
import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import type { InternalAxiosRequestConfig } from 'axios';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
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

const NOW = new Date('2026-12-28T03:00:00Z'); // 28 Dec in Jakarta
const PATH = '/all-sociolla/search-report';
const ENDPOINT = '/v2/search/report';
const ROLE = 'all-sociolla.keyword-log-trend';

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = Object.fromEntries(
    Object.entries(admin.role_permission).filter(([k]) => k !== ROLE && k !== 'general-config.user-roles'),
  );
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}

const keywords = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    keyword: `serum ${String(i + 1)}`,
    total_search: String(1000 - i * 10),
    total_clicked: i === 1 ? null : String(250 - i),
    total_row: String(n),
  }));
const DEFAULT_BODY = {
  list_report: keywords(3),
  timeline_report: [
    { per: '02-Dec-2026', keyword: 'serum 1', total_search: '600', total_clicked: '1', date_id: '2026-12-02' },
    { per: '03-Dec-2026', keyword: 'serum 1', total_search: '400', total_clicked: '1', date_id: '2026-12-03' },
    { per: '03-Dec-2026', keyword: 'serum 2', total_search: '990', total_clicked: '0', date_id: '2026-12-03' },
    { per: '05-Dec-2026', keyword: 'serum 3', total_search: '980', total_clicked: '0', date_id: '2026-12-05' },
  ],
};

interface Opts {
  perms?: Record<string, Record<string, string>>;
  fail?: StartOptions['fail'];
  body?: unknown;
}
async function open(path: string, opts: Opts = {}) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? { [ROLE]: { read: '1' } }),
    respond: (c: InternalAxiosRequestConfig) => {
      if (c.url === '/v2/tracker-sources') return { success: true, data: ['sociolla', 'soco', 'soco_app', 'soco'] };
      if (c.url === ENDPOINT) return { success: true, data: opts.body ?? DEFAULT_BODY };
      return undefined;
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
  });
  await flushPromises();
  await flushPromises();
  const calls = () => app.requests.filter((r) => r.url === ENDPOINT);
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
  await w.find('form.search-filters').trigger('submit');
  await settle();
}
const rows = (w: VueWrapper) => w.findAll('tbody tr').map((r) => r.findAll('td, th').map((c) => text(c.element)));
const chartOf = (w: VueWrapper) =>
  JSON.parse(text(must(w.find('.chart-stub').element))) as { x: string[]; series: [string, number[]][] };
const summaryOf = (w: VueWrapper) =>
  w.findAll('.ui-results-summary__item').map((d) => [d.find('dt').text(), d.find('dd').text()]);

describe('ADR-014: the report loads only on Search', () => {
  it('opening the page loads the tracker sources only', async () => {
    const { wrapper, calls, requests } = await open(PATH);
    expect(calls()).toHaveLength(0);
    expect(requests.some((r) => r.url === '/v2/tracker-sources')).toBe(true);
    expect(wrapper.text()).toContain('Choose a period and filters, then press Search');
  });

  it('Search sends the legacy params (1st of the month to today, top 10, daily) and writes them to the URL', async () => {
    const { wrapper, calls, router } = await open(PATH);
    await search(wrapper);
    expect(calls()).toHaveLength(1);
    expect(calls()[0]?.params).toEqual({
      country_code: 'id',
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      top_n: 10,
      per: 'daily',
    });
    expect(router.currentRoute.value.query).toMatchObject({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      top_n: '10',
      per: 'daily',
    });
  });

  it('a legacy link fills the form without loading; Search sends its keywords and sources', async () => {
    const { wrapper, calls } = await open(
      `${PATH}?keywords=serum&keywords=toner&platform=soco_app&top_n=5&per=monthly&start_date=2026-10-01&end_date=2026-12-15&__search=true&t=1`,
    );
    expect(calls()).toHaveLength(0);
    expect(wrapper.findAll('.ui-tags__tag').map((t) => text(t.element))).toEqual(['serum', 'toner']);
    await search(wrapper);
    expect(calls()[0]?.params).toEqual({
      country_code: 'id',
      start_date: '2026-10-01',
      end_date: '2026-12-15',
      top_n: 5,
      per: 'monthly',
      keywords: ['serum', 'toner'],
      platform: ['soco_app'],
    });
    expect(summaryOf(wrapper)).toEqual([
      ['Logged At', '01/Oct/2026 – 15/Dec/2026'],
      ['Keyword', 'serum, toner'],
      ['Tracker Source', 'Soco App'],
      ['Top', '5'],
      ['Per', 'Monthly'],
    ]);
  });

  it('a Top that is not a whole number from 1 to 1,000 is refused before any request', async () => {
    const { wrapper, calls } = await open(`${PATH}?top_n=10`);
    const top = must(wrapper.findAll('input').find((i) => i.attributes('type') === 'number'));
    await top.setValue('0');
    await search(wrapper);
    expect(calls()).toHaveLength(0);
    expect(wrapper.text()).toContain('Enter a whole number from 1 to 1,000.');
    await top.setValue('25');
    expect(wrapper.text()).not.toContain('Enter a whole number from 1 to 1,000.');
    await search(wrapper);
    expect(calls()[0]?.params).toMatchObject({ top_n: 25 });
  });

  it('editing the form after a search shows the filters-changed notice', async () => {
    const { wrapper } = await open(PATH);
    await search(wrapper);
    expect(wrapper.find('.ui-stale-notice').exists()).toBe(false);
    const top = must(wrapper.findAll('input').find((i) => i.attributes('type') === 'number'));
    await top.setValue('20');
    expect(wrapper.find('.ui-stale-notice').exists()).toBe(true);
  });
});

describe('results', () => {
  it('the table lists the keywords with clicks, searches and % clicked; sorting and paging stay local', async () => {
    const { wrapper, calls } = await open(PATH, { body: { list_report: keywords(15), timeline_report: [] } });
    await search(wrapper);
    expect(wrapper.findAll('thead th').map((c) => text(c.element))).toEqual([
      'No',
      'Keyword',
      'Total Clicked',
      'Total Search',
      '% Clicked',
    ]);
    expect(rows(wrapper).slice(0, 2)).toEqual([
      ['1', 'serum 1', '250', '1.000', '25,00'],
      ['2', 'serum 2', '0', '990', '0,00'], // a null click total counts as 0
    ]);
    expect(rows(wrapper)).toHaveLength(10);
    await must(wrapper.findAll('thead button').find((b) => text(b.element).startsWith('Total Search'))).trigger(
      'click',
    );
    await settle();
    expect(rows(wrapper)[0]?.[1]).toBe('serum 15');
    await must(wrapper.findAll('button').find((b) => text(b.element).startsWith('Next'))).trigger('click');
    await settle();
    expect(rows(wrapper)).toHaveLength(5);
    expect(calls()).toHaveLength(1);
  });

  it('the chart has one line per keyword, most searched first, over every day of the search (0 where none)', async () => {
    const { wrapper } = await open(`${PATH}?start_date=2026-12-01&end_date=2026-12-05&per=daily&top_n=10`);
    await search(wrapper);
    expect(chartOf(wrapper)).toEqual({
      x: ['01/Dec/2026', '02/Dec/2026', '03/Dec/2026', '04/Dec/2026', '05/Dec/2026'],
      series: [
        ['serum 1', [0, 600, 400, 0, 0]],
        ['serum 2', [0, 0, 990, 0, 0]],
        ['serum 3', [0, 0, 0, 0, 980]],
      ],
    });
    expect(wrapper.find('.search-report__note').exists()).toBe(false);
  });

  it('monthly periods read YYYY/Mon; above 8 keywords the chart draws the 8 most searched and says so', async () => {
    const timeline = Array.from({ length: 10 }, (_, i) => ({
      per: 'Nov-2026',
      keyword: `k${String(i + 1)}`,
      total_search: String(100 - i),
    }));
    const { wrapper } = await open(`${PATH}?start_date=2026-10-15&end_date=2026-12-02&per=monthly&top_n=10`, {
      body: { list_report: keywords(10), timeline_report: timeline },
    });
    await search(wrapper);
    const chart = chartOf(wrapper);
    expect(chart.x).toEqual(['2026/Oct', '2026/Nov', '2026/Dec']);
    expect(chart.series).toHaveLength(8);
    expect(chart.series[0]).toEqual(['k1', [0, 100, 0]]);
    expect(text(wrapper.find('.search-report__note').element)).toBe(
      'The chart shows the 8 most searched of 10 keywords; the table lists all of them.',
    );
  });

  it('no searches: both cards say so', async () => {
    const { wrapper } = await open(PATH, { body: { list_report: [], timeline_report: [] } });
    await search(wrapper);
    expect(wrapper.findAll('.search-report__empty').map((p) => text(p.element))).toEqual([
      'No searches match these filters.',
      'No searches match these filters.',
    ]);
  });

  it('a failed request shows an error with Try again, which asks again', async () => {
    let failing = true;
    const { wrapper, calls } = await open(PATH, { fail: (c) => (failing && c.url === ENDPOINT ? 500 : undefined) });
    await search(wrapper);
    expect(wrapper.find('.chart-stub').exists()).toBe(false);
    failing = false;
    await must(wrapper.findAll('button').find((b) => text(b.element) === 'Try again')).trigger('click');
    await settle();
    expect(calls().length).toBeGreaterThanOrEqual(2);
    expect(wrapper.find('.chart-stub').exists()).toBe(true);
  });
});

describe('permissions', () => {
  it('without read the page says so and loads nothing', async () => {
    const { wrapper, calls } = await open(PATH, { perms: {} });
    expect(calls()).toHaveLength(0);
    expect(wrapper.text()).not.toContain('Choose a period and filters');
  });

  it('Config Permission shows with roles access and links to this menu', async () => {
    const { wrapper } = await open(PATH, {
      perms: { [ROLE]: { read: '1' }, 'general-config.user-roles': { read: '1' } },
    });
    const link = must(wrapper.findAll('a').find((a) => text(a.element) === 'Config Permission'));
    expect(link.attributes('href')).toContain('menu_name=all_sociolla_search_report');
  });
});
