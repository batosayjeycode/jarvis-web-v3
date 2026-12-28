// Same Store Sales Growth through the real app: route, guard, session, HTTP and query cache.
// ADR-014 (explicit Search) acceptance first, then ADR-015 loading (full and chunked), then the page.
import { enableAutoUnmount, flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { confirmExport, dialogError, dialogStrategy, exportDialog, setDialogField } from '../../helpers/export-dialog';
import { sessionNamed } from '../../fixtures/sessions';

enableAutoUnmount(afterEach);

const EXPORT_URL = 'https://s3.example.test/jarvis/SSSG%20Rule-1.xlsx?X-Amz-Date=20261227T030000Z&X-Amz-Expires=3600';
const NOW = new Date('2026-12-27T03:00:00Z'); // 10:00 in Jakarta
const MAIN = '/v2/sinclair/sssg-rules';
const PATH = '/sinclair/same-store-sales-growth';
const SEARCHED = `${PATH}?start_year=2025&end_year=2026`;

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = { ...admin.role_permission };
  delete role_permission['sinclair.sssg-rules'];
  delete role_permission['general-config.user-roles'];
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}
const READ_EXPORT = { 'sinclair.sssg-rules': { read: '1', 'export-data': '1' } };

/** `count` stores, ordered by store_id like the API's stable order. */
function stores(count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(5, '0');
    return {
      store_id: `s${n}`,
      store_name: i === 1 ? 'Sociolla Kokas (KOKAS)' : `Store ${n} (S${n})`,
      opening_date: i === 0 ? '2020-01-15T00:00:00.000Z' : null,
      country: i % 2 === 0 ? 'Indonesia' : 'Vietnam',
      is_active: i === 2 ? 'No' : 'Yes',
      comp_2025: i % 3 === 0,
      comp_2026: true,
      total_data: String(count),
    };
  });
}

interface Opts {
  perms?: Record<string, Record<string, string>>;
  rows?: Record<string, unknown>[];
  /** recordsTotal to report instead of the row count. */
  total?: number;
  /** The API before the backend patch: it ignores `is_no_limit` and returns `limit` rows. */
  unpatched?: boolean;
  allowExport?: boolean;
  /** The answer to the background export request (default: a queued job with its S3 link). */
  exportAnswer?: object;
  fail?: StartOptions['fail'];
}
async function open(path: string, opts: Opts = {}) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const all = opts.rows ?? stores(3);
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? READ_EXPORT),
    // Like jarvis-api with the SSSG patch: `is_no_limit=true` → SqlUtils' 10,000-row window from skip.
    respond: (c: InternalAxiosRequestConfig) => {
      if (c.url === '/v2/check-permission') return { success: opts.allowExport ?? true };
      if (c.url === MAIN && (c.params as { send_to_worker?: boolean }).send_to_worker) {
        return opts.exportAnswer ?? { success: true, data: { url: EXPORT_URL, log_id: 'l1' } };
      }
      if (c.url === MAIN) {
        const p = c.params as { skip: number; limit: number; is_no_limit?: boolean };
        const rows = p.is_no_limit && !opts.unpatched ? 10_000 : p.limit;
        const data = all.slice(p.skip, p.skip + rows);
        return { success: true, data: { data, recordsTotal: data.length ? String(opts.total ?? all.length) : 0 } };
      }
      return undefined;
    },
    // Like sociolla-core's qs-parser: this route is not registered, so jarvis-api's fallback cap of 100.
    fail: (c) => {
      if (c.url === MAIN && Number((c.params as { limit: unknown }).limit) > 100) return 400;
      return opts.fail?.(c);
    },
  });
  await flushPromises();
  const calls = () => app.requests.filter((r) => r.url === MAIN);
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
/** Search submits the form (an unattached test DOM does not submit forms on a button click). */
async function press(w: VueWrapper, label: string): Promise<void> {
  if (label === 'Search') await w.find('form.sssg-filters').trigger('submit');
  else await button(w, label).trigger('click');
  await flushPromises();
}
const field = (w: VueWrapper, label: string): DOMWrapper<HTMLInputElement> => {
  const lab = must(
    w.findAll('label').find((l) => text(l.element).replace(/\s*\*$/, '') === label),
    `label ${label}`,
  );
  return must(w.find<HTMLInputElement>(`#${must(lab.attributes('for'), 'for')}`), `input ${label}`);
};
/** The footer's page field (legacy pagination-new): type a page, Enter. */
async function goTo(w: VueWrapper, n: number): Promise<void> {
  const input = w.find<HTMLInputElement>('input.ui-pagination__go-input');
  await input.setValue(String(n));
  await input.trigger('keydown', { key: 'Enter' });
  await flushPromises();
}
const bodyIds = (w: VueWrapper) => w.findAll('tbody tr').map((r) => text(r.findAll('td, th')[0]?.element));

describe('ADR-014: main data loads only on Search', () => {
  it('opening the page requests nothing', async () => {
    const { wrapper, calls } = await open(PATH);
    expect(calls()).toHaveLength(0);
    expect(wrapper.text()).toContain('Choose a year range, then press Search');
    expect(field(wrapper, 'Start year').element.value).toBe('2024');
    expect(field(wrapper, 'End year').element.value).toBe('2026');
  });

  it('reload with a searched URL refills the form but requests nothing', async () => {
    const { wrapper, calls } = await open(SEARCHED);
    expect(calls()).toHaveLength(0);
    expect(field(wrapper, 'Start year').element.value).toBe('2025');
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('changing the years requests nothing; Search sends the latest values and persists them', async () => {
    const { wrapper, router, calls } = await open(SEARCHED);
    await field(wrapper, 'Start year').setValue('2023');
    await flushPromises();
    expect(calls()).toHaveLength(0);
    await press(wrapper, 'Search');
    expect(calls()).toHaveLength(1);
    expect(must(calls()[0]).params).toEqual({
      start_year: '2023',
      end_year: '2026',
      order_by: 'store_id',
      order_by_type: 'ASC',
      skip: 0,
      limit: 10,
      is_no_limit: true,
      country_code: 'id',
    });
    expect(router.currentRoute.value.query).toEqual({ start_year: '2023', end_year: '2026', country_code: 'id' });
  });

  it('repeated clicks while a search runs send one request; every Search asks again', async () => {
    const { wrapper, calls } = await open(SEARCHED);
    const form = wrapper.find('form.sssg-filters');
    void form.trigger('submit');
    void form.trigger('submit');
    void form.trigger('submit');
    await flushPromises();
    expect(calls()).toHaveLength(1);
    await press(wrapper, 'Search');
    expect(calls()).toHaveLength(2);
  });

  it('invalid years show errors and request nothing', async () => {
    const { wrapper, calls } = await open(PATH);
    await field(wrapper, 'Start year').setValue('20x2');
    await field(wrapper, 'End year').setValue('2019');
    await press(wrapper, 'Search');
    expect(calls()).toHaveLength(0);
    expect(field(wrapper, 'Start year').element.value).toBe('202');
    expect(wrapper.text()).toContain('Enter a 4-digit year.');
    await field(wrapper, 'Start year').setValue('2018');
    await flushPromises();
    expect(wrapper.text()).not.toContain('Enter a 4-digit year.');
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
    expect(calls()).toHaveLength(1);
    expect(wrapper.text()).toContain('Choose a year range, then press Search');
  });

  it('edited years never look like they produced the shown results', async () => {
    const { wrapper } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(wrapper.text()).not.toContain('Years changed');
    await field(wrapper, 'End year').setValue('2027');
    await flushPromises();
    expect(wrapper.text()).toContain('Years changed');
    expect(wrapper.findAll('thead th').map((th) => text(th.element))).toContain('Comp Store 2026');
    await field(wrapper, 'End year').setValue('2026');
    await flushPromises();
    expect(wrapper.text()).not.toContain('Years changed');
  });

  it('switching country drops the results and requests nothing', async () => {
    const { wrapper, session, calls } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(bodyIds(wrapper)).toHaveLength(3);
    await session.switchCountry('vn');
    await flushPromises();
    expect(calls()).toHaveLength(1);
    expect(wrapper.find('table').exists()).toBe(false);
  });
});

describe('ADR-015: every store on Search, in load-all windows (limit=10 & is_no_limit=true)', () => {
  const list = (calls: InternalAxiosRequestConfig[]) =>
    calls.map((c) => {
      const q = c.params as { skip: number; limit: number; is_no_limit?: boolean };
      return `${String(q.skip)}+${String(q.limit)}${q.is_no_limit ? ' all' : ''}`;
    });
  const sortStoreId = async (w: VueWrapper): Promise<void> => {
    await must(w.findAll('thead button').find((b) => b.text().startsWith('Store Id'))).trigger('click');
    await flushPromises();
  };

  it('one request keeps the core limit (10 ≤ 100); sorting, filtering and paging never ask again', async () => {
    const { wrapper, calls } = await open(SEARCHED, { rows: stores(25) });
    await press(wrapper, 'Search');
    expect(list(calls())).toEqual(['0+10 all']);
    expect(text(wrapper.find('.sssg-page__count').element)).toMatch(/^25 stores · 2025–2026 · results from/);
    expect(bodyIds(wrapper)).toHaveLength(10);
    await goTo(wrapper, 3);
    expect(bodyIds(wrapper)).toEqual(['s00021', 's00022', 's00023', 's00024', 's00025']);
    await sortStoreId(wrapper);
    await sortStoreId(wrapper);
    expect(bodyIds(wrapper)[0]).toBe('s00025');
    await field(wrapper, 'Store Name').setValue('kokas');
    await flushPromises();
    expect(bodyIds(wrapper)).toEqual(['s00002']);
    expect(text(wrapper.find('.sssg-page__count').element)).toMatch(/^1 of 25 stores/);
    expect(calls()).toHaveLength(1);
  });

  it.each([
    [10_000, ['0+10 all']],
    [16_598, ['0+10 all', '10000+10 all']],
    [50_000, ['0+10 all', '10000+10 all', '20000+10 all', '30000+10 all', '40000+10 all']],
    [100_000, Array.from({ length: 10 }, (_, i) => `${String(i * 10_000)}+10 all`)],
  ])(
    '%i stores: every window loads on Search; then zero requests for the last page and sorting',
    async (count, expected) => {
      const { wrapper, calls } = await open(SEARCHED, { rows: lightStores(count) });
      await press(wrapper, 'Search');
      expect(list(calls())).toEqual(expected);
      expect(text(wrapper.find('.sssg-page__count').element)).toMatch(
        new RegExp(`^${count.toLocaleString('en-US')} stores · 2025–2026`),
      );
      expect(wrapper.text()).toContain(`/ ${Math.ceil(count / 10).toLocaleString('en-US')} Next`);
      const input = wrapper.find<HTMLInputElement>('input.ui-pagination__go-input');
      await input.setValue(String(Math.ceil(count / 10)));
      await input.trigger('keydown', { key: 'Enter' });
      await flushPromises();
      expect(bodyIds(wrapper).at(-1)).toBe(`s${String(count).padStart(6, '0')}`);
      await sortStoreId(wrapper);
      await sortStoreId(wrapper);
      expect(bodyIds(wrapper)[0]).toBe(`s${String(count).padStart(6, '0')}`);
      expect(calls()).toHaveLength(expected.length);
    },
    60_000,
  );

  it('an API without the backend change (ignores is_no_limit) is an explicit error, not 10 stores', async () => {
    const { wrapper } = await open(SEARCHED, { rows: stores(25), unpatched: true });
    await press(wrapper, 'Search');
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).toContain('the server returned 10 of the first 25 matching records');
    expect(wrapper.text()).toContain('has the backend change been deployed?');
  });
});

/** Many stores, cheaply: the fields the table needs and nothing more. */
function lightStores(count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, i) => ({
    store_id: `s${String(i + 1).padStart(6, '0')}`,
    store_name: `Store ${String(i + 1)}`,
    comp_2025: i % 2 === 0,
    comp_2026: true,
  }));
}

describe('Same Store Sales Growth', () => {
  it('Reset puts Display back to 10 rows per page', async () => {
    const { wrapper } = await open(SEARCHED, { rows: stores(150) });
    await press(wrapper, 'Search');
    const size = () => wrapper.find<HTMLInputElement>('.ui-pagination__size-input');
    await size().setValue('25');
    await size().trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(bodyIds(wrapper)).toHaveLength(25);
    await press(wrapper, 'Reset');
    await press(wrapper, 'Search');
    expect(size().element.value).toBe('10');
    expect(bodyIds(wrapper)).toHaveLength(10);
  });

  it('a page after the last stays on the current page with a toast', async () => {
    const { wrapper, session } = await open(SEARCHED, { rows: stores(25) });
    await press(wrapper, 'Search');
    await goTo(wrapper, 3);
    await goTo(wrapper, 4);
    expect(wrapper.find<HTMLInputElement>('input.ui-pagination__go-input').element.value).toBe('3');
    expect(session.toasts.map((t) => t.message)).toContain("Page 4 doesn't exist. The last page is 3.");
  });

  it('Display takes up to 100 rows per page; more restores the current value with a toast', async () => {
    const { wrapper, session } = await open(SEARCHED, { rows: stores(150) });
    await press(wrapper, 'Search');
    const size = wrapper.find<HTMLInputElement>('.ui-pagination__size-input');
    await size.setValue('101');
    await size.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect([size.element.value, bodyIds(wrapper).length]).toEqual(['10', 10]);
    expect(session.toasts.map((t) => t.message)).toContain('Display can show at most 100 rows per page.');
    await size.setValue('100');
    await size.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(bodyIds(wrapper)).toHaveLength(100);
  });

  it('renders legacy columns: formatted date, Yes/No comp flags per searched year', async () => {
    const { wrapper } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(wrapper.findAll('thead th').map((th) => text(th.element))).toEqual([
      'Store Id',
      'Store Name',
      'Opening Date',
      'Country',
      'Is Active',
      'Comp Store 2025',
      'Comp Store 2026',
    ]);
    const first = must(wrapper.findAll('tbody tr')[0])
      .findAll('td, th')
      .map((c) => text(c.element));
    expect(first).toEqual(['s00001', 'Store 00001 (S00001)', '15/Jan/2020', 'Indonesia', 'Yes', 'Yes', 'Yes']);
  });

  it('column filters: comp-store and active checkboxes, chips and Clear all', async () => {
    const { wrapper, calls } = await open(SEARCHED, { rows: stores(6) });
    await press(wrapper, 'Search');
    const box = (label: string) =>
      must(
        wrapper.findAll('label.ui-checkbox').find((l) => text(l.element) === label),
        label,
      ).find('input');
    await box('Comp store in 2025').setValue(true);
    await flushPromises();
    expect(bodyIds(wrapper)).toEqual(['s00001', 's00004']);
    await box('Active').setValue(true);
    await field(wrapper, 'Country').setValue('viet');
    await flushPromises();
    expect(bodyIds(wrapper)).toEqual(['s00004']);
    expect(wrapper.text()).toContain('Comp Store 2025');
    await field(wrapper, 'Opened from').setValue('2020-01-16');
    await flushPromises();
    expect(bodyIds(wrapper)).toEqual([]);
    expect(wrapper.text()).toContain('Opened from');
    await press(wrapper, 'Clear all');
    expect(bodyIds(wrapper)).toHaveLength(6);
    expect(calls()).toHaveLength(1);
  });

  it('no matching column filter shows a clear-filters state; no rules shows a no-match state', async () => {
    const { wrapper } = await open(SEARCHED);
    await press(wrapper, 'Search');
    await field(wrapper, 'Store Id').setValue('nothing');
    await flushPromises();
    expect(wrapper.text()).toContain('No stores match these column filters');
    const empty = await open(SEARCHED, { rows: [] });
    await press(empty.wrapper, 'Search');
    expect(empty.wrapper.text()).toContain('No SSSG rules for these years');
  });

  it('Reset clears results, column filters and the URL, and restores the default years', async () => {
    const { wrapper, router } = await open(`${PATH}?start_year=2020&end_year=2021&store_name=pim&country_code=id`);
    expect(field(wrapper, 'Start year').element.value).toBe('2020');
    await press(wrapper, 'Reset');
    expect(router.currentRoute.value.query).toEqual({ country_code: 'id' });
    expect(field(wrapper, 'Start year').element.value).toBe('2024');
  });

  it('server error → error state; Retry re-sends the same search', async () => {
    let failing = true;
    const { wrapper, calls } = await open(SEARCHED, { fail: (c) => (c.url === MAIN && failing ? 500 : undefined) });
    await press(wrapper, 'Search');
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    failing = false;
    await press(wrapper, 'Try again');
    expect(calls()).toHaveLength(2);
    expect(must(calls()[1]).params).toEqual(must(calls()[0]).params);
    expect(bodyIds(wrapper)).toHaveLength(3);
  });

  it('shows Config Permission and CSV only to users who may use them', async () => {
    const reader = await open(SEARCHED, { perms: { 'sinclair.sssg-rules': { read: '1' } } });
    await press(reader.wrapper, 'Search');
    expect(reader.wrapper.findAll('button').some((b) => b.text().trim() === 'Export')).toBe(false);
    expect(reader.wrapper.text()).not.toContain('Config Permission');
    const admin = await open(SEARCHED, {
      perms: { ...READ_EXPORT, 'general-config.user-roles': { read: '1' } },
    });
    expect(admin.wrapper.find('a[href*="menu_name=sinclair_same_store_sales_growth"]').exists()).toBe(true);
  });

  describe('Export (backend background Excel, like legacy)', () => {
    let saved: Blob[] = [];
    let names: string[] = [];
    let fetchCalls: { url: string; range: string | null }[] = [];
    let answers: Response[] = [];
    beforeEach(() => {
      saved = [];
      names = [];
      fetchCalls = [];
      answers = [];
      sessionStorage.clear();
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
      vi.stubGlobal(
        'fetch',
        vi.fn((url: string, init?: RequestInit) => {
          fetchCalls.push({ url, range: new Headers(init?.headers).get('Range') });
          return Promise.resolve(answers.shift() ?? new Response(null, { status: 404 }));
        }),
      );
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      sessionStorage.clear();
    });

    const tray = (w: VueWrapper): string =>
      w.find('.export-tray').exists() ? text(w.find('.export-tray').element) : '';
    async function checkNow(w: VueWrapper): Promise<void> {
      await must(
        w.findAll('.export-tray button').find((b) => b.text().trim() === 'Check now'),
        'Check now',
      ).trigger('click');
      await new Promise((r) => setTimeout(r, 0));
      await flushPromises();
    }

    it('queues the job with the applied years, then saves the file once the worker has uploaded it', async () => {
      const { wrapper, requests } = await open(SEARCHED, { rows: stores(12) });
      await press(wrapper, 'Search');
      await press(wrapper, 'Export');
      expect(dialogStrategy()).toBe('server');
      expect(exportDialog()?.querySelector('input[type="radio"]')).toBeNull(); // Excel only
      await confirmExport();
      expect(must(requests.find((r) => r.url === '/v2/check-permission')).params).toMatchObject({
        permission: 'sinclair.sssg-rules',
        action: 'export-data',
      });
      const queued = must(requests.find((r) => (r.params as { send_to_worker?: boolean }).send_to_worker));
      expect(queued.params).toMatchObject({
        start_year: '2025',
        end_year: '2026',
        is_export_excel: 1,
        fname: 'SSSG Rule',
        send_to_worker: true,
        send_to_email: 'u@example.test',
      });
      // Like legacy: FilterInput requires limit and skip even for the export; the worker ignores them.
      expect(queued.params).toMatchObject({ limit: 10, skip: 0 });
      expect(queued.params).not.toHaveProperty('is_no_limit');
      expect(requests.some((r) => r.url === '/user-logs/visit')).toBe(true);
      expect(exportDialog()).toBeNull();
      expect(tray(wrapper)).toContain('SSSG Rule.xlsx');
      expect(tray(wrapper)).toContain('Preparing your file');

      await checkNow(wrapper); // not uploaded yet (S3 404)
      expect(fetchCalls.at(-1)).toEqual({ url: EXPORT_URL, range: 'bytes=0-0' });
      expect(saved).toHaveLength(0);

      answers.push(new Response('x', { status: 206 }), new Response('file', { status: 200 }));
      await checkNow(wrapper);
      expect(names).toEqual(['SSSG Rule.xlsx']);
      expect(await must(saved[0]).text()).toBe('file');
      expect(tray(wrapper)).toContain('Downloaded');
      expect(sessionStorage.getItem('JARVIS_V3_EXPORT_JOBS')).toBe('[]');
    });

    it('closing the card stops waiting for the file', async () => {
      const { wrapper } = await open(SEARCHED);
      await press(wrapper, 'Search');
      await press(wrapper, 'Export');
      await confirmExport();
      await wrapper.find('.export-tray button[aria-label^="Stop waiting"]').trigger('click');
      await flushPromises();
      expect(wrapper.find('.export-tray').exists()).toBe(false);
      expect(sessionStorage.getItem('JARVIS_V3_EXPORT_JOBS')).toBe('[]');
    });

    it('needs a valid email, since the backend only queues a job that has one', async () => {
      const { wrapper, requests } = await open(SEARCHED);
      await press(wrapper, 'Search');
      await press(wrapper, 'Export');
      await setDialogField('Email', 'not-an-email');
      await confirmExport();
      expect(exportDialog()?.textContent).toContain('Enter a valid email address.');
      expect(requests.some((r) => (r.params as { send_to_worker?: boolean }).send_to_worker)).toBe(false);
    });

    it("shows the backend's limit message in the dialog", async () => {
      const { wrapper } = await open(SEARCHED, {
        fail: (c) =>
          (c.params as { send_to_worker?: boolean }).send_to_worker
            ? { status: 400, data: { errorCode: 'max_limit', message: 'Max 1,000,000 rows' } }
            : undefined,
      });
      await press(wrapper, 'Search');
      await press(wrapper, 'Export');
      await confirmExport();
      expect(dialogError()).toBe('Max 1,000,000 rows');
      expect(wrapper.find('.export-tray').exists()).toBe(false);
    });

    it('a reload picks a waiting job up again; one past its deadline says it will arrive by email', async () => {
      const job = { fileName: 'SSSG Rule', format: 'xlsx', url: EXPORT_URL, email: 'u@example.test', attempt: 2 };
      sessionStorage.setItem(
        'JARVIS_V3_EXPORT_JOBS',
        JSON.stringify([
          { ...job, id: 'a', startedAt: NOW.getTime(), deadline: NOW.getTime() + 60_000 },
          { ...job, id: 'b', fileName: 'Old', startedAt: 0, deadline: 1 },
        ]),
      );
      answers.push(new Response('file', { status: 200 })); // the ranged request was ignored: whole file
      const { wrapper } = await open(SEARCHED);
      await new Promise((r) => setTimeout(r, 0));
      await flushPromises();
      expect(names).toEqual(['SSSG Rule.xlsx']);
      expect(tray(wrapper)).toContain('Downloaded');
      expect(tray(wrapper)).toContain('Old.xlsx');
      expect(tray(wrapper)).toContain('Still being prepared. It will be sent to u@example.test.');
      expect(fetchCalls).toHaveLength(1); // no second download, and none for the expired job
    });

    it('a refused check shows a message and queues nothing', async () => {
      const { wrapper, requests } = await open(SEARCHED, { allowExport: false });
      await press(wrapper, 'Search');
      await press(wrapper, 'Export');
      await confirmExport();
      expect(dialogError()).toBe('You no longer have permission to export this data.');
      expect(requests.some((r) => (r.params as { send_to_worker?: boolean }).send_to_worker)).toBe(false);
    });
  });
});
