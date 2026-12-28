// The Contribution Dashboard through the real app: route, guard, session, HTTP and query cache.
// The ADR-014 acceptance criteria (explicit Search) are the first describe block.
import { enableAutoUnmount, flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { confirmExport, dialogError } from '../../helpers/export-dialog';
import { sessionNamed } from '../../fixtures/sessions';

enableAutoUnmount(afterEach);

const NOW = new Date('2026-12-26T03:00:00Z'); // 10:00 in Jakarta

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = { ...admin.role_permission };
  delete role_permission['sinclair.contribution-dashboard-category'];
  delete role_permission['sinclair.contribution-dashboard-brand'];
  delete role_permission['general-config.user-roles'];
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}
const READ_BOTH = {
  'sinclair.contribution-dashboard-category': { read: '1', 'export-data': '1' },
  'sinclair.contribution-dashboard-brand': { read: '1' },
};

const CATEGORY_DATA = {
  data: [
    { store_name: 'Sociolla PIM', store_alias: 'PIM', store_size: '95', Skin_Care: '22.00%', Make_Up: '35.50%' },
    { store_name: 'Sociolla Kokas', store_alias: 'KOKAS', store_size: '120', Skin_Care: '40.00%', Make_Up: '20.00%' },
  ],
  grandtotal: [{ Skin_Care: '30.00%' }, { Make_Up: '18.00%' }],
};
const STORES = [
  { id: 1, id_store: 'm1', store_name: 'Sociolla PIM', store_alias: 'PIM' },
  { id: 2, id_store: 'm2', store_name: 'Sociolla Kokas', store_alias: 'KOKAS' },
];
const BRANDS = [
  { id: 9, brand: 'Wardah', id_brand: 'b9' },
  { id: 10, brand: 'Emina', id_brand: 'b10' },
];

interface Opts {
  perms?: Record<string, Record<string, string>>;
  contribution?: unknown;
  allowExport?: boolean;
  fail?: StartOptions['fail'];
}
async function open(path: string, opts: Opts = {}) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? READ_BOTH),
    respond: (c: InternalAxiosRequestConfig) => {
      if (c.url === '/v2/store/list') return { success: true, data: STORES };
      if (c.url === '/v2/brands/list-name') return { success: true, data: BRANDS };
      if (c.url === '/v2/check-permission') return { success: opts.allowExport ?? true };
      if (c.url?.startsWith('/v2/sinclair/contribution-dashboard/'))
        return { success: true, data: opts.contribution ?? CATEGORY_DATA };
      return undefined;
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
  });
  await flushPromises();
  const calls = (prefix: string) => app.requests.filter((r) => r.url?.startsWith(prefix));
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

const MAIN = '/v2/sinclair';
const SEARCHED = '/sinclair/contribution-dashboard?section=category&start_date=2026-12-01&end_date=2026-12-10&top=5';

async function press(w: VueWrapper, label: 'Search' | 'Reset' | 'Export' | 'Try again'): Promise<void> {
  if (label === 'Search') await w.find('form').trigger('submit');
  else await button(w, label).trigger('click');
  await flushPromises();
}
const topInput = (w: VueWrapper) => must(w.findAll('input[type="number"]')[0], 'Top input');
const bodyStores = (w: VueWrapper) => w.findAll('tbody tr').map((r) => text(r.find('th').element));

describe('ADR-014: main data loads only on Search', () => {
  it('opening the page requests no main data, only the option list', async () => {
    const { wrapper, calls } = await open('/sinclair/contribution-dashboard');
    expect(calls(MAIN)).toHaveLength(0);
    expect(calls('/v2/store/list')).toHaveLength(1);
    expect(wrapper.text()).toContain('Choose your filters, then press Search');
  });

  it('reload with a searched URL refills the form but requests nothing', async () => {
    const { wrapper, calls } = await open(SEARCHED);
    expect(calls(MAIN)).toHaveLength(0);
    expect((topInput(wrapper).element as HTMLInputElement).value).toBe('5');
    expect(wrapper.text()).toContain('Choose your filters, then press Search');
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('changing filters requests nothing', async () => {
    const { wrapper, calls } = await open('/sinclair/contribution-dashboard');
    await topInput(wrapper).setValue('7');
    const tags = must(wrapper.findAll('input').find((i) => i.attributes('placeholder') === 'Type categories'));
    await tags.setValue('Skin Care');
    await tags.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(calls(MAIN)).toHaveLength(0);
  });

  it('Search sends the latest filter values and persists them in the URL', async () => {
    const { wrapper, router, calls } = await open(SEARCHED);
    await topInput(wrapper).setValue('7');
    await press(wrapper, 'Search');
    expect(calls(MAIN)).toHaveLength(1);
    expect(must(calls(MAIN)[0]).params).toMatchObject({ limit: 7, start_date: '2026-12-01', end_date: '2026-12-10' });
    expect(router.currentRoute.value.query.top).toBe('7');
  });

  it('repeated clicks while a search runs send one request', async () => {
    const { wrapper, calls } = await open(SEARCHED);
    const form = wrapper.find('form');
    void form.trigger('submit');
    void form.trigger('submit');
    void form.trigger('submit');
    await flushPromises();
    expect(calls(MAIN)).toHaveLength(1);
  });

  it('every Search asks the server, even with unchanged filters', async () => {
    const { wrapper, calls } = await open(SEARCHED);
    await press(wrapper, 'Search');
    await press(wrapper, 'Search');
    expect(calls(MAIN)).toHaveLength(2);
  });

  it('back/forward and returning to the page request nothing', async () => {
    const { wrapper, router, calls } = await open(SEARCHED);
    await press(wrapper, 'Search');
    await router.push('/');
    await flushPromises();
    await router.push(SEARCHED);
    await flushPromises();
    router.back();
    await flushPromises();
    router.forward();
    await flushPromises();
    expect(calls(MAIN)).toHaveLength(1);
    expect(wrapper.text()).toContain('Choose your filters, then press Search');
  });

  it('edited filters never look like they produced the shown results', async () => {
    const { wrapper } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(wrapper.text()).not.toContain('Filters changed');
    await topInput(wrapper).setValue('9');
    await flushPromises();
    expect(wrapper.find('[role="status"]').text()).toContain('Filters changed');
    expect(bodyStores(wrapper)).toHaveLength(2);
    await topInput(wrapper).setValue('5');
    await flushPromises();
    expect(wrapper.text()).not.toContain('Filters changed');
  });

  it('switching country drops the results and requests nothing', async () => {
    const { wrapper, session, calls } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(bodyStores(wrapper)).toHaveLength(2);
    await session.switchCountry('vn');
    await flushPromises();
    expect(calls(MAIN)).toHaveLength(1);
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).toContain('Choose your filters, then press Search');
  });
});

describe('Contribution Dashboard', () => {
  it('renders in v3 with the permitted tabs and the actions the user may use', async () => {
    const { wrapper, router, calls } = await open('/sinclair/contribution-dashboard');
    expect(router.currentRoute.value.name).toBe('ContributionDashboard');
    expect(wrapper.find('h1').text()).toBe('Contribution Dashboard');
    expect(wrapper.findAll('[role="tab"]').map((t) => t.text())).toEqual(['Category', 'Brand']);
    expect(calls('/v2/brands')).toHaveLength(0);
    // Config Permission needs general-config.user-roles; CSV needs export-data on the tab.
    expect(wrapper.text()).not.toContain('Config Permission');
    expect(wrapper.text()).toContain('Export');
  });

  it('Search with defaults writes the legacy URL and sends the legacy params', async () => {
    const { wrapper, router, calls } = await open('/sinclair/contribution-dashboard?country_code=id');
    await press(wrapper, 'Search');
    expect(router.currentRoute.value.query).toEqual({
      country_code: 'id',
      section: 'category',
      start_date: '2026-12-19',
      end_date: '2026-12-26',
      value_type: 'gross',
      value_mode: 'before_discount',
      top: '20',
    });
    const request = must(calls('/v2/sinclair/contribution-dashboard/category')[0]);
    expect(request.params).toMatchObject({
      start_date: '2026-12-19',
      end_date: '2026-12-26',
      value_type: 'gross',
      value_mode: 'before_discount',
      tab: 'top-categories',
      limit: 20,
      skip: 0,
    });
    expect(Object.keys(request.params as object)).not.toContain('t');
  });

  it('shows the table with fixed columns, colour bands and Grand Total in the footer; sorting never refetches', async () => {
    const { wrapper, calls } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(wrapper.text()).toContain('Results from');
    const headers = wrapper.findAll('thead th').map((th) => th.text());
    expect(headers).toEqual(['Store Name', 'Store Alias', 'Size', 'Skin Care', 'Make Up']);
    expect(bodyStores(wrapper)).toEqual(['Sociolla PIM', 'Sociolla Kokas']);
    expect(text(wrapper.find('tfoot th').element)).toBe('Grand Total');
    const kokasSkin = wrapper.findAll('tbody tr')[1]?.findAll('td')[2];
    expect(kokasSkin?.classes()).toContain('contribution-cell--up-2');
    expect(text(kokasSkin?.element)).toBe('40.00% (30% or more above the Grand Total)');

    const sortSkin = must(wrapper.findAll('thead button').find((b) => b.text().startsWith('Skin Care')));
    await sortSkin.trigger('click');
    expect(wrapper.findAll('thead th')[3]?.attributes('aria-sort')).toBe('ascending');
    await sortSkin.trigger('click');
    expect(wrapper.findAll('thead th')[3]?.attributes('aria-sort')).toBe('descending');
    expect(bodyStores(wrapper)).toEqual(['Sociolla Kokas', 'Sociolla PIM']);
    expect(text(wrapper.find('tfoot th').element)).toBe('Grand Total');
    expect(calls(MAIN)).toHaveLength(1);
  });

  it('Brand tab: loads brands, sends brand names as keywords; switching tabs starts clean', async () => {
    const brands = encodeURIComponent(JSON.stringify([{ id: 9, brand: 'Wardah', id_brand: 'b9' }]));
    const stores = encodeURIComponent(JSON.stringify([{ id: 1, id_store: 'm1', store_name: 'Sociolla PIM (PIM)' }]));
    const { wrapper, router, calls } = await open(
      `/sinclair/contribution-dashboard?section=brand&start_date=2026-12-01&end_date=2026-12-10&brands=${brands}&stores=${stores}`,
    );
    expect(calls('/v2/brands/list-name')).toHaveLength(1);
    // The HTTP layer adds country_code to every request, like the legacy interceptor.
    expect(must(calls('/v2/brands/list-name')[0]).params).toEqual({
      length: 5000,
      is_show_all: true,
      country_code: 'id',
    });
    await press(wrapper, 'Search');
    expect(must(calls('/v2/sinclair/contribution-dashboard/brand')[0]).params).toMatchObject({
      keywords: ['Wardah'],
      stores: ['m1'],
      tab: 'top-brands',
      limit: 30,
    });
    await must(wrapper.findAll('[role="tab"]').find((t) => t.text() === 'Category')).trigger('mousedown');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ section: 'category', country_code: 'id' });
    expect(wrapper.text()).toContain('Choose your filters, then press Search');
    expect(calls(MAIN)).toHaveLength(1);
  });

  it('shows only the tabs the user can read; a forbidden section falls back', async () => {
    const { wrapper, calls } = await open(
      '/sinclair/contribution-dashboard?section=category&start_date=2026-12-01&end_date=2026-12-02',
      { perms: { 'sinclair.contribution-dashboard-brand': { read: '1' }, 'general-config.user-roles': { read: '1' } } },
    );
    expect(wrapper.findAll('[role="tab"]').map((t) => t.text())).toEqual(['Brand']);
    await press(wrapper, 'Search');
    expect(calls('/v2/sinclair/contribution-dashboard/brand')).toHaveLength(1);
    expect(calls('/v2/sinclair/contribution-dashboard/category')).toHaveLength(0);
    expect(wrapper.findAll('button').some((b) => b.text().trim() === 'Export')).toBe(false);
    const config = must(wrapper.findAll('a').find((a) => a.text() === 'Config Permission'));
    expect(config.attributes('href')).toContain('menu_name=sinclair_contribution_dashboard_brand');
  });

  it('empty result → no-match state; Reset returns to the first-time state and defaults', async () => {
    const { wrapper, router } = await open(SEARCHED, { contribution: { data: [], grandtotal: [] } });
    await press(wrapper, 'Search');
    expect(wrapper.text()).toContain('No contribution data for these filters');
    await press(wrapper, 'Reset');
    expect(router.currentRoute.value.query).toEqual({ section: 'category', country_code: 'id' });
    expect(wrapper.text()).toContain('Choose your filters, then press Search');
    expect((topInput(wrapper).element as HTMLInputElement).value).toBe('20');
  });

  it('server error → error state; Retry re-sends the same search', async () => {
    let fail = true;
    const { wrapper, calls } = await open(SEARCHED, {
      fail: (c) => (fail && c.url?.startsWith(MAIN) ? 500 : undefined),
    });
    await press(wrapper, 'Search');
    expect(wrapper.text()).toContain('Try again');
    expect(wrapper.find('table').exists()).toBe(false);
    fail = false;
    await press(wrapper, 'Try again');
    expect(calls(MAIN)).toHaveLength(2);
    expect(must(calls(MAIN)[1]).params).toEqual(must(calls(MAIN)[0]).params);
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);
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

    it('re-checks the permission on the server, then saves the sorted table of the applied search', async () => {
      const { wrapper, calls } = await open(SEARCHED);
      await press(wrapper, 'Search');
      await must(wrapper.findAll('thead button').find((b) => b.text().startsWith('Skin Care'))).trigger('click');
      await press(wrapper, 'Export');
      await confirmExport();
      expect(must(calls('/v2/check-permission')[0]).params).toEqual({
        permission: 'sinclair.contribution-dashboard-category',
        action: 'export-data',
        country_code: 'id',
      });
      // Device-local time, like legacy save-file.js.
      expect(names).toHaveLength(1);
      expect(must(names[0])).toMatch(/^Contribution Dashboard - category-2026-12-2[56] \d{2}:\d{2}:\d{2}\.csv$/);
      expect(await must(saved[0]).text()).toBe(
        'Store Name,Store Alias,Size,Skin Care,Make Up\r\nSociolla PIM,PIM,95,22.00%,35.50%\r\nSociolla Kokas,KOKAS,120,40.00%,20.00%\r\nGrand Total,,,30.00%,18.00%',
      );
      expect(calls(MAIN)).toHaveLength(1);
    });

    it('a refused check shows a message and saves nothing', async () => {
      const { wrapper } = await open(SEARCHED, { allowExport: false });
      await press(wrapper, 'Search');
      await press(wrapper, 'Export');
      await confirmExport();
      expect(saved).toHaveLength(0);
      expect(dialogError()).toBe('You no longer have permission to export this data.');
    });
  });
});
