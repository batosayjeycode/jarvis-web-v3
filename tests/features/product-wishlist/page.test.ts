// B2C Product Wishlist through the real app: route, guard, session, HTTP and query cache.
// ADR-014 (explicit Search) acceptance first, then ADR-015 loading, then the page.
import { enableAutoUnmount, flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import type { LoadingStrategy } from '@/platform/data';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import {
  chooseFormat,
  confirmExport,
  dialogError,
  dialogStrategy,
  exportDialog,
  setDialogField,
} from '../../helpers/export-dialog';
import { sessionNamed } from '../../fixtures/sessions';

enableAutoUnmount(afterEach);

const NOW = new Date('2026-12-27T03:00:00Z');
const MAIN = '/v2/wishlist';
const PATH = '/b2c-sociolla/product-wishlist';
const SEARCHED = `${PATH}?start_date=2026-11-01&end_date=2026-11-02&keyword=serum`;
const ROLE = 'b2c-sociolla.product-wishlist';

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = { ...admin.role_permission };
  delete role_permission['b2c-sociolla.product-wishlist'];
  delete role_permission['general-config.user-roles'];
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}
const READ_EXPORT = { [ROLE]: { read: '1', 'export-data': '1' } };

/** Rows as the API sends them: grouped columns, the count (a pg bigint string) and the window total. */
function wishes(count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, i) => ({
    reference: `R${String(i + 1).padStart(5, '0')}`,
    product_name: i === 1 ? 'Glow Serum' : `Product ${String(i + 1)}`,
    product_attribute: i % 2 ? '30ml' : null,
    brand: 'Brand A',
    product_isactive: 1,
    total_wishlist: String(count - i),
    total_rows: String(count),
  }));
}

const cellOf = (row: Record<string, unknown>, key: string): string => {
  const v = row[key];
  return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
};

interface Opts {
  perms?: Record<string, Record<string, string>>;
  rows?: Record<string, unknown>[];
  strategy?: LoadingStrategy;
  allowExport?: boolean;
  fail?: StartOptions['fail'];
  /** The API before the load-all change: it ignores `is_no_limit` and returns `limit` rows. */
  unpatched?: boolean;
}
async function open(path: string, opts: Opts = {}) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const all = opts.rows ?? wishes(3);
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? READ_EXPORT),
    // Like jarvis-api with the load-all change: `is_no_limit=true` → the 10,000-row window from skip, unless
    // `unpatched`; ORDER BY the column, then product_name; recordsTotal from the first row.
    respond: (c: InternalAxiosRequestConfig) => {
      if (c.url === '/v2/check-permission') return { success: opts.allowExport ?? true };
      if (c.url === MAIN) {
        const p = c.params as {
          skip: number;
          limit: number;
          is_no_limit?: boolean;
          order_by?: string;
          order_by_type?: string;
        };
        const key = p.order_by ?? 'reference';
        const sign = p.order_by_type === 'DESC' ? -1 : 1;
        const ordered = [...all].sort(
          (a, b) =>
            sign * cellOf(a, key).localeCompare(cellOf(b, key), 'en', { numeric: true }) ||
            cellOf(a, 'product_name').localeCompare(cellOf(b, 'product_name')),
        );
        const data = ordered.slice(p.skip, p.skip + (p.is_no_limit && !opts.unpatched ? 10_000 : p.limit));
        return { success: true, data: { data, recordsTotal: data[0]?.total_rows ?? 0 } };
      }
      return undefined;
    },
    // Like sociolla-core's qs-parser: /v2/wishlist is not registered, so the fallback cap of 100.
    fail: (c) => {
      if (c.url === MAIN && Number((c.params as { limit: unknown }).limit) > 100) return 400;
      return opts.fail?.(c);
    },
    ...(opts.strategy ? { loadingStrategy: opts.strategy } : {}),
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
  if (label === 'Search') await w.find('form.wishlist-filters').trigger('submit');
  else await button(w, label).trigger('click');
  await flushPromises();
}
function keywordInput(w: VueWrapper): DOMWrapper<HTMLInputElement> {
  const lab = must(
    w.findAll('label').find((l) => text(l.element) === 'Keyword'),
    'label Keyword',
  );
  return w.find<HTMLInputElement>(`#${must(lab.attributes('for'), 'for')}`);
}
/** The footer's page field: type a page, Enter. */
async function goTo(w: VueWrapper, n: number): Promise<void> {
  const input = w.find<HTMLInputElement>('input.ui-pagination__go-input');
  await input.setValue(String(n));
  await input.trigger('keydown', { key: 'Enter' });
  await flushPromises();
}
const rowsOf = (w: VueWrapper) => w.findAll('tbody tr').map((r) => r.findAll('td, th').map((c) => text(c.element)));
const refs = (w: VueWrapper) => rowsOf(w).map((r) => r[0]);
const count = (w: VueWrapper) => text(w.find('.product-wishlist__count').element);

describe('ADR-014: main data loads only on Search', () => {
  it('opening the page requests nothing', async () => {
    const { wrapper, calls } = await open(PATH);
    expect(calls()).toHaveLength(0);
    expect(wrapper.text()).toContain('Choose a period, then press Search');
  });

  it('reload with a searched URL refills the form but requests nothing', async () => {
    const { wrapper, calls } = await open(SEARCHED);
    expect(calls()).toHaveLength(0);
    expect(keywordInput(wrapper).element.value).toBe('serum');
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('editing requests nothing; Search sends the default period and the latest keyword, and persists them', async () => {
    const { wrapper, router, calls } = await open(PATH);
    await keywordInput(wrapper).setValue('glow');
    await flushPromises();
    expect(calls()).toHaveLength(0);
    await press(wrapper, 'Search');
    expect(calls()).toHaveLength(1);
    expect(must(calls()[0]).params).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-27',
      keyword: 'glow',
      skip: 0,
      limit: 10,
      is_no_limit: true,
      country_code: 'id',
    });
    expect(router.currentRoute.value.query).toMatchObject({
      start_date: '2026-12-01',
      end_date: '2026-12-27',
      keyword: 'glow',
    });
  });

  it('repeated clicks while a search runs send one request; every Search asks again', async () => {
    const { wrapper, calls } = await open(PATH);
    const form = wrapper.find('form.wishlist-filters');
    void form.trigger('submit');
    void form.trigger('submit');
    void form.trigger('submit');
    await flushPromises();
    expect(calls()).toHaveLength(1);
    await press(wrapper, 'Search');
    expect(calls()).toHaveLength(2);
  });

  it('edited filters never look like they produced the shown results', async () => {
    const { wrapper } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(wrapper.find('.product-wishlist__changed').exists()).toBe(false);
    await keywordInput(wrapper).setValue('toner');
    await flushPromises();
    expect(wrapper.find('.product-wishlist__changed').exists()).toBe(true);
    expect(refs(wrapper)).toHaveLength(3);
  });

  it('switching country drops the results and requests nothing', async () => {
    const { wrapper, session, calls } = await open(SEARCHED);
    await press(wrapper, 'Search');
    await session.switchCountry('vn');
    await flushPromises();
    expect(calls()).toHaveLength(1);
    expect(wrapper.find('table').exists()).toBe(false);
  });
});

describe('ADR-015: every product on Search, in load-all windows (limit=10 & is_no_limit=true)', () => {
  const list = (calls: InternalAxiosRequestConfig[]) =>
    calls.map((c) => {
      const q = c.params as { skip: number; limit: number; is_no_limit?: boolean; order_by?: string };
      return `${String(q.skip)}+${String(q.limit)}${q.is_no_limit ? ' all' : ''}${q.order_by ? ` ${q.order_by}` : ''}`;
    });
  const gotoPage = async (w: VueWrapper, n: number): Promise<void> => {
    const input = w.find<HTMLInputElement>('input.ui-pagination__go-input');
    await input.setValue(String(n));
    await input.trigger('keydown', { key: 'Enter' });
    await flushPromises();
  };
  const sortBy = async (w: VueWrapper, label: string): Promise<void> => {
    await must(w.findAll('thead button').find((b) => b.text().startsWith(label))).trigger('click');
    await flushPromises();
  };

  it('one request keeps the core limit (10 ≤ 100); paging, sorting and CSV never ask again', async () => {
    const { wrapper, calls } = await open(SEARCHED, { rows: wishes(250) });
    await press(wrapper, 'Search');
    expect(list(calls())).toEqual(['0+10 all']);
    expect(count(wrapper)).toMatch(/^250 products · results from/);
    await gotoPage(wrapper, 25);
    expect(refs(wrapper).at(-1)).toBe('R00250');
    await sortBy(wrapper, 'Total Wishlist');
    expect(rowsOf(wrapper)[0]?.[4]).toBe('1');
    await sortBy(wrapper, 'Brand');
    await press(wrapper, 'Export');
    await confirmExport();
    expect(calls()).toHaveLength(1);
  });

  it.each([
    [10_000, ['0+10 all']],
    [16_598, ['0+10 all', '10000+10 all']],
    [50_000, ['0+10 all', '10000+10 all', '20000+10 all', '30000+10 all', '40000+10 all']],
  ])(
    '%i products: every window loads on Search; then zero requests for the last page and sorting',
    async (n, expected) => {
      const { wrapper, calls } = await open(SEARCHED, { rows: wishes(n) });
      await press(wrapper, 'Search');
      expect(list(calls())).toEqual(expected);
      expect(count(wrapper)).toMatch(new RegExp(`^${n.toLocaleString('en-US')} products · results from`));
      await gotoPage(wrapper, Math.ceil(n / 10));
      expect(refs(wrapper).at(-1)).toBe(`R${String(n).padStart(5, '0')}`);
      await sortBy(wrapper, 'Total Wishlist');
      expect(rowsOf(wrapper)[0]?.[4]).toBe('1');
      expect(calls()).toHaveLength(expected.length);
    },
    60_000,
  );

  it('an API without the backend change (ignores is_no_limit) is an explicit error, not 10 products', async () => {
    const { wrapper } = await open(SEARCHED, { rows: wishes(25), unpatched: true });
    await press(wrapper, 'Search');
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).toContain('the server returned 10 of the first 25 matching records');
    expect(wrapper.text()).toContain('has the backend change been deployed?');
  });

  it('a product sent twice across windows is an explicit error, not a duplicate row', async () => {
    const rows = wishes(10_005);
    rows[10_000] = { ...must(rows[9_999]), reference: 'R10000', total_wishlist: '0' }; // same identity
    const { wrapper } = await open(SEARCHED, { rows });
    await press(wrapper, 'Search');
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).toContain('sent twice');
  });
});

describe('Product Wishlist', () => {
  it('Reset puts Display back to 10 rows per page', async () => {
    const { wrapper } = await open(SEARCHED, { rows: wishes(150) });
    await press(wrapper, 'Search');
    const size = () => wrapper.find<HTMLInputElement>('.ui-pagination__size-input');
    await size().setValue('25');
    await size().trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(refs(wrapper)).toHaveLength(25);
    await press(wrapper, 'Reset');
    await press(wrapper, 'Search');
    expect(size().element.value).toBe('10');
    expect(refs(wrapper)).toHaveLength(10);
  });

  it('a page after the last stays on the current page with a toast', async () => {
    const { wrapper, session } = await open(SEARCHED, { rows: wishes(25) });
    await press(wrapper, 'Search');
    await goTo(wrapper, 3);
    await goTo(wrapper, 4);
    expect(wrapper.find<HTMLInputElement>('input.ui-pagination__go-input').element.value).toBe('3');
    expect(session.toasts.map((t) => t.message)).toContain("Page 4 doesn't exist. The last page is 3.");
  });

  it('Display takes up to 100 rows per page; more restores the current value with a toast', async () => {
    const { wrapper, session } = await open(SEARCHED, { rows: wishes(150) });
    await press(wrapper, 'Search');
    const size = wrapper.find<HTMLInputElement>('.ui-pagination__size-input');
    await size.setValue('101');
    await size.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect([size.element.value, refs(wrapper).length]).toEqual(['10', 10]);
    expect(session.toasts.map((t) => t.message)).toContain('Display can show at most 100 rows per page.');
    await size.setValue('100');
    await size.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(refs(wrapper)).toHaveLength(100);
  });

  it('renders the legacy columns with values as sent', async () => {
    const { wrapper } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(wrapper.findAll('thead th').map((th) => text(th.element))).toEqual([
      'Reference',
      'Product Name',
      'Product Attribute',
      'Brand',
      'Total Wishlist',
    ]);
    expect(rowsOf(wrapper)[1]).toEqual(['R00002', 'Glow Serum', '30ml', 'Brand A', '2']);
    expect(count(wrapper)).toMatch(/^3 products · results from/);
  });

  it('marks the searched keyword in every column, case-insensitive; editing the keyword does not move the marks', async () => {
    const rows = wishes(3).map((r, i) => (i === 0 ? { ...r, brand: 'SERUM Lab' } : r));
    const { wrapper } = await open(SEARCHED, { rows }); // keyword=serum
    await press(wrapper, 'Search');
    const marks = () => wrapper.findAll('tbody mark').map((m) => m.text());
    expect(marks()).toEqual(['SERUM', 'Serum']);
    expect(text(must(wrapper.findAll('tbody tr')[1]).find('mark').element.closest('td, th'))).toBe('Glow Serum');
    await keywordInput(wrapper).setValue('glow');
    await flushPromises();
    expect(marks()).toEqual(['SERUM', 'Serum']);
  });

  it('no keyword → no marks', async () => {
    const { wrapper } = await open(`${PATH}?start_date=2026-11-01&end_date=2026-11-02`);
    await press(wrapper, 'Search');
    expect(wrapper.findAll('tbody mark')).toHaveLength(0);
  });

  it('no match → no-match state; Reset returns to the defaults and the initial state', async () => {
    const { wrapper, router } = await open(SEARCHED, { rows: [] });
    await press(wrapper, 'Search');
    expect(wrapper.text()).toContain('No wishlisted products match');
    await press(wrapper, 'Reset');
    expect(router.currentRoute.value.query).not.toHaveProperty('keyword');
    expect(keywordInput(wrapper).element.value).toBe('');
    expect(wrapper.text()).toContain('Choose a period, then press Search');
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
    expect(refs(wrapper)).toHaveLength(3);
  });

  it('a malformed row fails the whole search with a message', async () => {
    const { wrapper } = await open(SEARCHED, { rows: [{ reference: 'x', total_rows: '1' }] });
    await press(wrapper, 'Search');
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).toContain('The server sent wishlists in an unexpected format');
  });

  it('shows Config Permission and CSV only to users who may use them; no read → no page', async () => {
    const reader = await open(SEARCHED, { perms: { [ROLE]: { read: '1' } } });
    expect(reader.wrapper.findAll('button').some((b) => b.text().trim() === 'Export')).toBe(false);
    expect(reader.wrapper.text()).not.toContain('Config Permission');
    const admin = await open(SEARCHED, { perms: { ...READ_EXPORT, 'general-config.user-roles': { read: '1' } } });
    expect(admin.wrapper.find('a[href*="menu_name=b2c_product_wishlist"]').exists()).toBe(true);
    expect(button(admin.wrapper, 'Export').attributes('disabled')).toBeDefined();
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

    it('re-checks the permission, then saves every row in the shown order (all pages)', async () => {
      const { wrapper, calls, requests } = await open(SEARCHED, { rows: wishes(130) });
      await press(wrapper, 'Search');
      await press(wrapper, 'Export');
      await confirmExport();
      expect(must(requests.find((r) => r.url === '/v2/check-permission')).params).toEqual({
        permission: ROLE,
        action: 'export-data',
        country_code: 'id',
      });
      expect(must(names[0])).toMatch(/^Product wishlist-2026-12-2[78] \d{2}:\d{2}:\d{2}\.csv$/);
      const lines = (await must(saved[0]).text()).split('\r\n');
      expect(lines).toHaveLength(131);
      expect(lines[0]).toBe('Reference,Product Name,Product Attribute,Brand,Total Wishlist');
      expect(lines[130]).toBe('R00130,Product 130,30ml,Brand A,1');
      expect(calls()).toHaveLength(1);
    });

    it('auto: the loaded rows become an Excel file in the browser, with no request to the backend', async () => {
      const { wrapper, calls, requests } = await open(SEARCHED, { rows: wishes(30) });
      await press(wrapper, 'Search');
      await press(wrapper, 'Export');
      expect(dialogStrategy()).toBe('client');
      expect(exportDialog()?.textContent).toContain('30 row(s) already loaded');
      expect(exportDialog()?.textContent).not.toContain('Email');
      await chooseFormat('xlsx');
      await setDialogField('File name', 'My wishlist');
      await confirmExport();
      await vi.waitFor(() => {
        expect(names).toHaveLength(1);
      });
      await flushPromises();
      expect(must(names[0])).toMatch(/^My wishlist-2026-12-2[78] \d{2}:\d{2}:\d{2}\.xlsx$/);
      const head = new Uint8Array(await must(saved[0]).arrayBuffer()).slice(0, 2);
      expect(String.fromCharCode(...head)).toBe('PK');
      expect(calls()).toHaveLength(1); // the search only
      expect(requests.some((r) => (r.params as { send_to_worker?: unknown } | undefined)?.send_to_worker)).toBe(false);
      expect(
        requests.filter((r) => r.url === '/user-logs/visit').map((r) => JSON.parse(String(r.data)) as unknown),
      ).toContainEqual(expect.objectContaining({ action: 'pre_download_csv' }));
      expect(exportDialog()).toBeNull();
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
