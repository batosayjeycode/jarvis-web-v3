// Sinclair Footfall through the real app: route, guard, session, HTTP and query cache. ECharts itself is replaced
// by a stand-in (jsdom cannot draw it); UiChart's own tests cover the chart.
import { enableAutoUnmount, flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import type { InternalAxiosRequestConfig } from 'axios';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { confirmExport, dialogError, isExportRequest, queuedExport, trayText } from '../../helpers/export-dialog';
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

const NOW = new Date('2026-12-28T03:00:00Z');
const MAIN = '/v2/sinclair/footfall';
const PATH = '/sinclair/footfall';
const ROLE = 'sinclair.footfall';
const STORES = [
  { id: 1, id_store: 'm1', store_name: 'Sociolla PIM', store_alias: 'PIM' },
  { id: 2, id_store: 'm2', store_name: 'Sociolla Kokas', store_alias: 'KOKAS' },
  { id: 3, id_store: 'm3', store_name: 'Sociolla Quiet', store_alias: 'QUIET' },
];
const storesParam = (ids: string[]): string =>
  encodeURIComponent(
    JSON.stringify(
      STORES.filter((s) => ids.includes(s.id_store)).map((s) => ({
        store_name: `${s.store_name} (${s.store_alias})`,
        id_store: s.id_store,
        store_alias: s.store_alias,
      })),
    ),
  );
const RANGE = 'start_date=2026-11-01&end_date=2026-11-12';
const ALL = `${PATH}?${RANGE}&action=all&all_store=1`;
const TWO = `${PATH}?${RANGE}&stores=${storesParam(['m1', 'm2', 'm3'])}&action=all&all_store=0`;
const COMPARE = `${PATH}?${RANGE}&period=custom&start_date_compare=2026-10-01&end_date_compare=2026-10-02&action=all&all_store=1`;

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = { ...admin.role_permission };
  delete role_permission['sinclair.footfall'];
  delete role_permission['general-config.user-roles'];
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}
const READ_EXPORT = { [ROLE]: { read: '1', 'export-data': '1' } };

const day = (i: number): string => `2026-11-${String(i + 1).padStart(2, '0')}`;
/** Like jarvis-api: one row per day, counts as SUM strings; All Store → total_*, otherwise per alias. */
function footfall(params: Record<string, unknown>): Record<string, unknown> {
  const rowsFor = (days: number, base: number) =>
    Array.from({ length: days }, (_, i) =>
      params.all_store === 1
        ? { created_at: day(i), total_enter: String(base + i), total_exit: String(base + i - 1) }
        : {
            created_at: day(i),
            enter_pim: String(base + i),
            exit_pim: String(base),
            enter_kokas: '2',
            exit_kokas: '1',
            enter_quiet: '0',
            exit_quiet: '0',
          },
    );
  const sum = (rows: Record<string, unknown>[]) =>
    rows.reduce<Record<string, number>>((acc, r) => {
      for (const [k, v] of Object.entries(r)) if (k !== 'created_at') acc[k] = (acc[k] ?? 0) + Number(v);
      return acc;
    }, {});
  const data = rowsFor(12, 1000);
  const data_compare = params.start_date_compare ? rowsFor(2, 500) : [];
  return {
    data,
    data_compare,
    data_footer: { sub_total: sum(data), grand_total: sum(data) },
    data_footer_compare: { sub_total: sum(data_compare), grand_total: sum(data_compare) },
  };
}

interface Opts {
  perms?: Record<string, Record<string, string>>;
  empty?: boolean;
  allowExport?: boolean;
  fail?: StartOptions['fail'];
}
async function open(path: string, opts: Opts = {}) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? READ_EXPORT),
    respond: (c: InternalAxiosRequestConfig) => {
      if (isExportRequest(c)) return queuedExport('Sinclar Footfall.csv');
      if (c.url === '/v2/check-permission') return { success: opts.allowExport ?? true };
      if (c.url === '/v2/store/list') return { success: true, data: STORES };
      if (c.url === MAIN) {
        const body = opts.empty
          ? { data: [], data_compare: [], data_footer: { grand_total: {} }, data_footer_compare: { grand_total: {} } }
          : footfall(c.params as Record<string, unknown>);
        return { success: true, data: body };
      }
      return undefined;
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
  });
  await flushPromises();
  await flushPromises();
  const calls = (url = MAIN) => app.requests.filter((r) => r.url === url && !isExportRequest(r));
  return { ...app, calls };
}
afterEach(() => {
  vi.useRealTimers();
});

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const button = (w: VueWrapper, label: string): DOMWrapper<HTMLButtonElement> =>
  must(
    w.findAll('button').find((b) => b.text().trim() === label),
    `button ${label}`,
  );
async function press(w: VueWrapper, label: string): Promise<void> {
  if (label === 'Search') await w.find('form.footfall-filters').trigger('submit');
  else await button(w, label).trigger('click');
  await flushPromises();
  await flushPromises();
}
const sections = (w: VueWrapper) => w.findAll('section.footfall__block');
const rowsOf = (s: DOMWrapper<Element>) =>
  s.findAll('tbody tr').map((r) => r.findAll('td, th').map((c) => text(c.element)));
const footOf = (s: DOMWrapper<Element>) =>
  s.findAll('tfoot tr').map((r) => r.findAll('td, th').map((c) => text(c.element)));
const chartOf = (s: DOMWrapper<Element>) =>
  JSON.parse(text(must(s.find('.chart-stub').element))) as { x: string[]; series: [string, number[]][] };

describe('ADR-014: main data loads only on Search', () => {
  it('opening the page loads the store list only', async () => {
    const { wrapper, calls } = await open(PATH);
    expect(calls()).toHaveLength(0);
    expect(calls('/v2/store/list')).toHaveLength(1);
    expect(wrapper.text()).toContain('Choose a period and stores, then press Search');
  });

  it('a searched URL (Period Type included) refills the form but requests nothing', async () => {
    const { wrapper, calls } = await open(`${ALL}&period=hourly`);
    expect(calls()).toHaveLength(0);
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).toContain('Hourly');
  });

  it('Search sends the legacy parameters once and keeps the URL', async () => {
    const { wrapper, router, calls } = await open(PATH);
    await press(wrapper, 'Search');
    expect(calls()).toHaveLength(1);
    expect(must(calls()[0]).params).toEqual({
      start_date: '2026-12-21',
      end_date: '2026-12-28',
      action: 'all',
      all_store: 1,
      country_code: 'id',
    });
    expect(router.currentRoute.value.query).toEqual({
      country_code: 'id',
      start_date: '2026-12-21',
      end_date: '2026-12-28',
      action: 'all',
      all_store: '1',
    });
  });

  it('selected stores are sent as ids; Compare sends its range and no period', async () => {
    const a = await open(TWO);
    await press(a.wrapper, 'Search');
    expect(must(a.calls()[0]).params).toMatchObject({ all_store: 0, stores: ['m1', 'm2', 'm3'] });
    a.wrapper.unmount();
    const b = await open(COMPARE);
    await press(b.wrapper, 'Search');
    const params = must(b.calls()[0]).params as Record<string, unknown>;
    expect(params).toMatchObject({ start_date_compare: '2026-10-01', end_date_compare: '2026-10-02' });
    expect(params.period).toBeUndefined();
  });

  it('switching country drops the results and requests nothing', async () => {
    const { wrapper, session, calls } = await open(ALL);
    await press(wrapper, 'Search');
    await session.switchCountry('vn');
    await flushPromises();
    expect(calls()).toHaveLength(1);
    expect(wrapper.find('table').exists()).toBe(false);
  });
});

describe('table', () => {
  it('All Store: one store group, Enter/Exit counts with "." grouping, 10 rows a page', async () => {
    const { wrapper } = await open(ALL);
    await press(wrapper, 'Search');
    const [s] = sections(wrapper);
    const section = must(s);
    expect(text(section.find('h2').element)).toBe('Period 01/Nov/2026 s/d 12/Nov/2026');
    expect(section.findAll('thead th[scope="colgroup"]').map((th) => text(th.element))).toEqual(['All Store']);
    expect(section.findAll('thead tr:last-child th').map((th) => text(th.element))).toEqual(['Date', 'Enter', 'Exit']);
    const rows = rowsOf(section);
    expect(rows).toHaveLength(10);
    expect(rows[0]).toEqual(['01/Nov/2026', '1.000', '999']);
  });

  it('Subtotal sums this page, Total the whole range; both follow paging and sorting', async () => {
    const { wrapper } = await open(ALL);
    await press(wrapper, 'Search');
    const section = must(sections(wrapper)[0]);
    // Days 1–10: enter 1000..1009, exit 999..1008. All 12 days: enter 12,066, exit 12,054.
    expect(footOf(section)).toEqual([
      ['Subtotal', '10.045', '10.035'],
      ['Total', '12.066', '12.054'],
    ]);
    const input = section.find<HTMLInputElement>('input.ui-pagination__go-input');
    await input.setValue('2');
    await input.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(rowsOf(section).map((r) => r[0])).toEqual(['11/Nov/2026', '12/Nov/2026']);
    expect(footOf(section)[0]).toEqual(['Subtotal', '2.021', '2.019']);

    await must(section.findAll('thead button').find((b) => b.text().startsWith('Date'))).trigger('click');
    await must(section.findAll('thead button').find((b) => b.text().startsWith('Date'))).trigger('click');
    await flushPromises();
    expect(rowsOf(section)[0]?.[0]).toBe('12/Nov/2026');
  });

  it('stores: a group per active store; a store with no footfall in the range has no column', async () => {
    const { wrapper } = await open(TWO);
    await press(wrapper, 'Search');
    const section = must(sections(wrapper)[0]);
    expect(section.findAll('thead th[scope="colgroup"]').map((th) => text(th.element))).toEqual([
      'Sociolla PIM (PIM)',
      'Sociolla Kokas (KOKAS)',
    ]);
    expect(rowsOf(section)[0]).toEqual(['01/Nov/2026', '1.000', '1.000', '2', '1']);
  });

  it('Compare: a second block for the compare range', async () => {
    const { wrapper } = await open(COMPARE);
    await press(wrapper, 'Search');
    const all = sections(wrapper);
    expect(all.map((s) => text(s.find('h2').element))).toEqual([
      'Period 01/Nov/2026 s/d 12/Nov/2026',
      'Period Compare 01/Oct/2026 s/d 02/Oct/2026',
    ]);
    expect(rowsOf(must(all[1]))).toEqual([
      ['01/Nov/2026', '500', '499'],
      ['02/Nov/2026', '501', '500'],
    ]);
  });

  it('Reset clears the results, the URL and the table view', async () => {
    const { wrapper, router } = await open(ALL);
    await press(wrapper, 'Search');
    const size = must(sections(wrapper)[0]).find<HTMLInputElement>('input.ui-pagination__size-input');
    await size.setValue('25');
    await size.trigger('keydown', { key: 'Enter' });
    await press(wrapper, 'Reset');
    expect(router.currentRoute.value.query).toEqual({ country_code: 'id' });
    expect(wrapper.find('table').exists()).toBe(false);
    await press(wrapper, 'Search');
    expect(must(sections(wrapper)[0]).find<HTMLInputElement>('input.ui-pagination__size-input').element.value).toBe(
      '10',
    );
  });

  it('Display above 100 is refused with a notice', async () => {
    const { wrapper, session } = await open(ALL);
    const toast = vi.spyOn(session, 'toastError');
    await press(wrapper, 'Search');
    const size = must(sections(wrapper)[0]).find<HTMLInputElement>('input.ui-pagination__size-input');
    await size.setValue('500');
    await size.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(toast).toHaveBeenCalledWith('Display can show at most 100 rows per page.');
  });
});

describe('chart', () => {
  it('grouped bars beside the table: every row in period order, Enter and Exit per store', async () => {
    const { wrapper } = await open(TWO);
    await press(wrapper, 'Search');
    const section = must(sections(wrapper)[0]);
    expect(text(section.find('figcaption').element)).toBe('Period 01/Nov/2026 - 12/Nov/2026');
    const chart = chartOf(section);
    expect(chart.x).toHaveLength(12);
    expect(chart.x[0]).toBe('01/Nov/2026');
    expect(chart.series.map((s) => s[0])).toEqual([
      '(Enter) Sociolla PIM (PIM)',
      '(Exit) Sociolla PIM (PIM)',
      '(Enter) Sociolla Kokas (KOKAS)',
      '(Exit) Sociolla Kokas (KOKAS)',
    ]);
    expect(chart.series[0]?.[1].slice(0, 3)).toEqual([1000, 1001, 1002]);
    expect(wrapper.find('.footfall__note').exists()).toBe(false);
  });
});

describe('states and access', () => {
  it('no rows: "No data"', async () => {
    const { wrapper } = await open(ALL, { empty: true });
    await press(wrapper, 'Search');
    expect(wrapper.text()).toContain('No data');
    expect(button(wrapper, 'Export').attributes('disabled')).toBeDefined();
  });

  it('a failed request shows the error with Try again', async () => {
    const { wrapper } = await open(ALL, { fail: (c) => (c.url === MAIN ? 500 : undefined) });
    await press(wrapper, 'Search');
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
  });

  it('without export-data there is no CSV; without read the page says so', async () => {
    const a = await open(ALL, { perms: { [ROLE]: { read: '1' } } });
    expect(a.wrapper.findAll('button').some((b) => b.text().trim() === 'Export')).toBe(false);
    a.wrapper.unmount();
    const b = await open(PATH, { perms: { [ROLE]: { read: '1' }, 'general-config.user-roles': { read: '1' } } });
    expect(b.wrapper.find('a[href*="menu_name=sinclair_footfall"]').exists()).toBe(true);
  });
});

describe('Export', () => {
  let saved: Blob[] = [];
  let names: string[] = [];
  beforeEach(() => {
    saved = [];
    names = [];
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: (blob: Blob) => {
        saved.push(blob);
        return 'blob:x';
      },
    });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => undefined });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
  });

  it('as legacy: queues the background CSV with the filters, each block sort and skip/limit', async () => {
    const { wrapper, calls, requests } = await open(COMPARE);
    await press(wrapper, 'Search');
    const headers = wrapper.findAll('thead button');
    await must(headers.find((h) => h.text().startsWith('Date'))).trigger('click'); // Period block: Date ascending
    await flushPromises();
    await press(wrapper, 'Export');
    await confirmExport();
    expect(must(calls('/v2/check-permission')[0]).params).toEqual({
      permission: ROLE,
      action: 'export-data',
      country_code: 'id',
    });
    const queued = must(requests.find(isExportRequest)).params as Record<string, unknown>;
    expect(queued).toMatchObject({
      start_date: '2026-11-01',
      start_date_compare: expect.any(String) as unknown,
      order_by: 'created_at',
      order_by_type: 'ASC',
      skip: 0,
      limit: 10,
      is_export_csv: 1,
      fname: 'Sinclar Footfall',
      send_to_worker: true,
      send_to_email: 'u@example.test',
    });
    expect(queued).not.toHaveProperty('order_by_compare'); // the compare block is unsorted
    expect(saved).toHaveLength(0);
    expect(trayText(wrapper)).toContain('Sinclar Footfall.csv');
    expect(calls()).toHaveLength(1);
  });

  it('a refused check shows a message and saves nothing', async () => {
    const { wrapper } = await open(ALL, { allowExport: false });
    await press(wrapper, 'Search');
    await press(wrapper, 'Export');
    await confirmExport();
    expect(dialogError()).toBe('You no longer have permission to export this data.');
    expect(saved).toHaveLength(0);
  });
});
