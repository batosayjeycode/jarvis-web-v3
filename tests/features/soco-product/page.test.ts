// SOCO Product through the real app: route, guard, session, HTTP and query cache.
// ADR-014 (explicit Search) acceptance first, then ADR-015 loading, then the page.
import { enableAutoUnmount, flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import type { LoadingStrategy } from '@/platform/data';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { confirmExport, dialogError, isExportRequest, queuedExport, trayText } from '../../helpers/export-dialog';
import { sessionNamed } from '../../fixtures/sessions';

enableAutoUnmount(afterEach);

const NOW = new Date('2026-12-27T03:00:00Z');
const MAIN = '/v2/soco-product-tags';
const PATH = '/soco/product';
const SEARCHED = `${PATH}?filter_by=concern&keyword=%5B%22glow%22%5D&active_in=%5B%7B%22label%22%3A%22Sociolla%22%2C%22value%22%3A%22sociolla%22%7D%5D`;

function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const role_permission = { ...admin.role_permission };
  delete role_permission['soco.product-hierarchy'];
  delete role_permission['general-config.user-roles'];
  return { ...admin, role_permission: { ...role_permission, ...perms }, country_code: [{ code: 'id' }] };
}
const READ_EXPORT = { 'soco.product-hierarchy': { read: '1', 'export-data': '1' } };

function products(count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, i) => ({
    id: 100 + i,
    id_product_attribute: `c${String(i + 1).padStart(5, '0')}`,
    reference: `REF-${String(i + 1)}`,
    ean13: `899${String(i).padStart(10, '0')}`,
    product_name: i === 1 ? 'Glow Serum Glow' : `Product ${String(i + 1)}`,
    product_attribute: i % 2 ? '30ml' : null,
    brand: 'Brand A',
    sellable_in_sociolla: i % 3 !== 0,
    total_review: 10 * i,
    registered_date: '2024-03-05T14:07:09.000Z',
    concern: i === 1 ? 'Acne, Dullness' : 'Dryness',
    total_row: String(count),
  }));
}

/** A row value as the fake API compares it (rows hold strings, numbers, booleans or null). */
const cellOf = (row: Record<string, unknown>, key: string): string => {
  const v = row[key];
  return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? String(v) : '';
};

interface Opts {
  perms?: Record<string, Record<string, string>>;
  rows?: Record<string, unknown>[];
  total?: number;
  strategy?: LoadingStrategy;
  allowExport?: boolean;
  fail?: StartOptions['fail'];
}
async function open(path: string, opts: Opts = {}) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const all = opts.rows ?? products(3);
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.perms ?? READ_EXPORT),
    respond: (c: InternalAxiosRequestConfig) => {
      if (isExportRequest(c)) return queuedExport('Soco Product - dashboard.csv');
      if (c.url === '/v2/check-permission') return { success: opts.allowExport ?? true };
      if (c.url === MAIN) {
        const p = c.params as { skip: number; limit: number; order_by?: string; order_by_type?: string };
        // Like the API: the requested column, then the unique id tie-break; limit clamped to 10,000.
        const key = p.order_by;
        const sign = p.order_by_type === 'DESC' ? -1 : 1;
        const ordered = key
          ? [...all].sort(
              (a, b) =>
                sign * cellOf(a, key).localeCompare(cellOf(b, key), 'en', { numeric: true }) ||
                Number(a.id) - Number(b.id),
            )
          : all;
        const data = ordered.slice(p.skip, p.skip + Math.min(p.limit, 10_000));
        return { success: true, data: { recordsTotal: opts.total ?? all.length, data } };
      }
      return undefined;
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
    ...(opts.strategy ? { loadingStrategy: opts.strategy } : {}),
  });
  await flushPromises();
  const calls = () => app.requests.filter((r) => r.url === MAIN && !isExportRequest(r));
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
  if (label === 'Search') await w.find('form.soco-filters').trigger('submit');
  else await button(w, label).trigger('click');
  await flushPromises();
}
/** The input of a labelled form field (tags inputs hide their placeholder once they hold a tag). */
async function addTag(w: VueWrapper, label: string, value: string): Promise<void> {
  const lab = must(
    w.findAll('label').find((l) => text(l.element) === label),
    `label ${label}`,
  );
  const input = w.find<HTMLInputElement>(`#${must(lab.attributes('for'), 'for')}`);
  await input.setValue(value);
  await input.trigger('keydown', { key: 'Enter' });
  await flushPromises();
}
/** The footer's page field (legacy pagination-new): type a page, Enter. */
async function goTo(w: VueWrapper, n: number): Promise<void> {
  const input = w.find<HTMLInputElement>('input.ui-pagination__go-input');
  await input.setValue(String(n));
  await input.trigger('keydown', { key: 'Enter' });
  await flushPromises();
}
const bodyIds = (w: VueWrapper) => w.findAll('tbody tr').map((r) => text(r.findAll('td, th')[0]?.element));
const header = (w: VueWrapper) => w.findAll('thead th').map((th) => text(th.element));

describe('ADR-014: main data loads only on Search', () => {
  it('opening the page requests nothing', async () => {
    const { wrapper, calls } = await open(PATH);
    expect(calls()).toHaveLength(0);
    expect(wrapper.text()).toContain('Choose your filters, then press Search');
  });

  it('reload with a searched URL refills the form but requests nothing', async () => {
    const { wrapper, calls } = await open(SEARCHED);
    expect(calls()).toHaveLength(0);
    expect(wrapper.text()).toContain('glow');
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('editing filters requests nothing; Search sends the latest values and persists them', async () => {
    const { wrapper, router, calls } = await open(PATH);
    await addTag(wrapper, 'Keyword', 'serum');
    await addTag(wrapper, 'Keyword Filter', 'acne');
    expect(calls()).toHaveLength(0);
    await press(wrapper, 'Search');
    expect(calls()).toHaveLength(1);
    expect(must(calls()[0]).params).toEqual({
      filter_by: 'level_1_category',
      keywords: ['serum'],
      keyword_filter: ['acne'],
      active_in: ['sociolla'],
      skip: 0,
      limit: 10_000,
      country_code: 'id',
    });
    expect(router.currentRoute.value.query).toEqual({
      filter_by: 'level_1_category',
      keyword: '["serum"]',
      keyword_filter: '["acne"]',
      active_in: '[{"label":"Sociolla","value":"sociolla"}]',
      country_code: 'id',
    });
  });

  it('repeated clicks while a search runs send one request; every Search asks again', async () => {
    // A fresh page: Search first writes the URL, so a click during that await must not slip through.
    const { wrapper, calls } = await open(PATH);
    const form = wrapper.find('form.soco-filters');
    void form.trigger('submit');
    void form.trigger('submit');
    void form.trigger('submit');
    await flushPromises();
    expect(calls()).toHaveLength(1);
    await press(wrapper, 'Search');
    expect(calls()).toHaveLength(2);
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
    expect(wrapper.text()).toContain('Choose your filters, then press Search');
  });

  it('edited filters never look like they produced the shown results', async () => {
    const { wrapper } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(wrapper.text()).not.toContain('Filters changed');
    await addTag(wrapper, 'Keyword', 'toner');
    expect(wrapper.find('.soco-product__changed').exists()).toBe(true);
    expect(bodyIds(wrapper)).toHaveLength(3);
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

describe('ADR-015: progressive chunks — the request limit is a chunk size, not the largest result', () => {
  const ranges = (calls: InternalAxiosRequestConfig[]) =>
    calls.map((c) => {
      const q = c.params as { skip: number; limit: number; order_by?: string; order_by_type?: string };
      const order = q.order_by ? ` ${q.order_by}:${q.order_by_type ?? ''}` : '';
      return `${String(q.skip)}+${String(q.limit)}${order}`;
    });
  const gotoPage = async (w: VueWrapper, n: number): Promise<void> => {
    const input = w.find<HTMLInputElement>('input.ui-pagination__go-input');
    await input.setValue(String(n));
    await input.trigger('keydown', { key: 'Enter' });
    await flushPromises();
  };

  it('16,598 products: Search loads 10,000 and shows all 1,660 pages; page 1,001 loads the remaining 6,598', async () => {
    const { wrapper, calls } = await open(SEARCHED, { rows: products(16_598) });
    await press(wrapper, 'Search');
    expect(wrapper.text()).not.toContain('incomplete');
    expect(ranges(calls())).toEqual(['0+10000']);
    expect(text(wrapper.find('.soco-product__count').element)).toMatch(/^16,598 products · 10,000 loaded · results/);
    expect(wrapper.text()).toContain('/ 1,660');
    await gotoPage(wrapper, 1_000);
    expect(bodyIds(wrapper)[9]).toBe(String(100 + 9_999));
    expect(calls()).toHaveLength(1);
    await gotoPage(wrapper, 1_001);
    expect(ranges(calls())).toEqual(['0+10000', '10000+10000']);
    expect(bodyIds(wrapper)[0]).toBe(String(100 + 10_000));
    expect(text(wrapper.find('.soco-product__count').element)).toMatch(/^16,598 products · results/);
    await gotoPage(wrapper, 1_660);
    expect(bodyIds(wrapper)).toHaveLength(8);
    expect(calls()).toHaveLength(2);
  });

  it('small chunks: pages within the loaded range never ask; each chunk is requested once', async () => {
    const { wrapper, calls } = await open(SEARCHED, { rows: products(25), strategy: { chunkSize: 10 } });
    await press(wrapper, 'Search');
    expect(bodyIds(wrapper)).toHaveLength(10);
    await goTo(wrapper, 3);
    expect(bodyIds(wrapper)).toEqual(['120', '121', '122', '123', '124']);
    await goTo(wrapper, 1);
    await goTo(wrapper, 3);
    expect(ranges(calls())).toEqual(['0+10', '20+10']);
    expect(calls().every((c) => c.params.limit === 10 && !('order_by' in c.params))).toBe(true);
  });

  it('a sort before everything is loaded is done by the server over every product; once all are loaded, sorting is local', async () => {
    const { wrapper, calls, requests } = await open(SEARCHED, { rows: products(25), strategy: { chunkSize: 10 } });
    await press(wrapper, 'Search');
    const sortBy = async (label: string) => {
      await must(wrapper.findAll('thead button').find((b) => b.text().startsWith(label))).trigger('click');
      await flushPromises();
    };
    await sortBy('Total Review');
    await sortBy('Total Review');
    expect(ranges(calls())).toEqual(['0+10', '0+10 total_review:ASC', '0+10 total_review:DESC']);
    expect(bodyIds(wrapper)[0]).toBe('124');
    await press(wrapper, 'Export');
    await confirmExport(); // background export (legacy): the worker builds the file in this order, nothing loads here
    expect(calls()).toHaveLength(3);
    expect(must(requests.find(isExportRequest)).params).toMatchObject({
      order_by: 'total_review',
      order_by_type: 'DESC',
    });
    await goTo(wrapper, 3); // the rest of this order loads as pages need it
    await sortBy('Reference');
    expect(calls()).toHaveLength(5);
    expect(bodyIds(wrapper)[0]).toBe('100');
  });

  it('the server data changing between chunks is an explicit error; Retry searches again', async () => {
    const rows = products(25);
    const { wrapper, calls } = await open(SEARCHED, { rows, strategy: { chunkSize: 10 } });
    await press(wrapper, 'Search');
    rows.push(...products(26).slice(25)); // a product was added after the first chunk
    await goTo(wrapper, 2);
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).toContain('The data changed on the server while the results were being loaded');
    await press(wrapper, 'Try again');
    expect(ranges(calls())).toEqual(['0+10', '10+10', '0+10']);
    expect(text(wrapper.find('.soco-product__count').element)).toMatch(/^26 products · 10 loaded/);
  });
});

describe('SOCO Product', () => {
  it('Reset puts Display back to 10 rows per page', async () => {
    const { wrapper } = await open(SEARCHED, { rows: products(150) });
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
    const { wrapper, session } = await open(SEARCHED, { rows: products(25) });
    await press(wrapper, 'Search');
    await goTo(wrapper, 3);
    await goTo(wrapper, 4);
    expect(wrapper.find<HTMLInputElement>('input.ui-pagination__go-input').element.value).toBe('3');
    expect(session.toasts.map((t) => t.message)).toContain("Page 4 doesn't exist. The last page is 3.");
  });

  it('Display takes up to 100 rows per page; more restores the current value with a toast', async () => {
    const { wrapper, session } = await open(SEARCHED, { rows: products(150) });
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

  it('renders the legacy columns with formatted values', async () => {
    const { wrapper } = await open(SEARCHED);
    await press(wrapper, 'Search');
    expect(header(wrapper).slice(0, 5)).toEqual(['Id', 'Reference', 'Ean 13', 'Product Name', 'Product Attribute']);
    expect(header(wrapper)).toHaveLength(40);
    const second = must(wrapper.findAll('tbody tr')[1])
      .findAll('td, th')
      .map((c) => text(c.element));
    expect(second.slice(0, 8)).toEqual([
      '101',
      'REF-2',
      '8990000000001',
      'Glow Serum Glow',
      '30ml',
      'Brand A',
      '',
      'Yes',
    ]);
    expect(second[12]).toBe('10,00');
    expect(second[13]).toBe('05/Mar/2024 14:07:09');
  });

  it('highlights keywords in searched columns and Keyword Filter terms in the Filter By column', async () => {
    const url = `${PATH}?filter_by=concern&keyword=%5B%22glow%22%5D&keyword_filter=%5B%22acne%22%5D&active_in=%5B%5D`;
    const { wrapper, calls } = await open(url);
    await press(wrapper, 'Search');
    expect(must(calls()[0]).params).not.toHaveProperty('active_in');
    const marks = wrapper.findAll('tbody mark').map((m) => m.text());
    expect(marks).toEqual(['Glow', 'Glow', 'Acne']);
  });

  it('Freeze pins the first five columns; Unfreeze releases them', async () => {
    const { wrapper } = await open(SEARCHED);
    await press(wrapper, 'Search');
    const sticky = () => wrapper.findAll('thead th.ui-table__cell--sticky').map((th) => text(th.element));
    expect(sticky()).toEqual(['Id', 'Reference', 'Ean 13', 'Product Name', 'Product Attribute']);
    expect(button(wrapper, 'Freeze').attributes('aria-pressed')).toBe('true');
    await press(wrapper, 'Unfreeze');
    expect(sticky()).toEqual([]);
    expect(button(wrapper, 'Unfreeze').attributes('aria-pressed')).toBe('true');
  });

  it('no match → no-match state; Reset returns to the defaults and the initial state', async () => {
    const { wrapper, router } = await open(SEARCHED, { rows: [] });
    await press(wrapper, 'Search');
    expect(wrapper.text()).toContain('No products match these filters');
    await press(wrapper, 'Reset');
    expect(router.currentRoute.value.query).toEqual({ country_code: 'id' });
    expect(wrapper.text()).toContain('Choose your filters, then press Search');
    expect(wrapper.text()).not.toContain('glow');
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
    const reader = await open(SEARCHED, { perms: { 'soco.product-hierarchy': { read: '1' } } });
    expect(reader.wrapper.findAll('button').some((b) => b.text().trim() === 'Export')).toBe(false);
    expect(reader.wrapper.text()).not.toContain('Config Permission');
    const admin = await open(SEARCHED, { perms: { ...READ_EXPORT, 'general-config.user-roles': { read: '1' } } });
    expect(admin.wrapper.find('a[href*="menu_name=soco_product"]').exists()).toBe(true);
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

    it('as legacy: re-checks the permission, then queues the background CSV with the filters and no paging', async () => {
      const { wrapper, calls, requests } = await open(SEARCHED, { rows: products(12) });
      await press(wrapper, 'Search');
      await press(wrapper, 'Export');
      await confirmExport();
      expect(must(requests.find((r) => r.url === '/v2/check-permission')).params).toEqual({
        permission: 'soco.product-hierarchy',
        action: 'export-data',
        country_code: 'id',
      });
      const queued = must(requests.find(isExportRequest)).params as Record<string, unknown>;
      expect(queued).toMatchObject({
        is_export_csv: 1,
        fname: 'Soco Product - dashboard',
        send_to_worker: true,
        send_to_email: 'u@example.test',
      });
      expect(Object.keys(queued)).not.toEqual(expect.arrayContaining(['skip']));
      expect(queued).not.toHaveProperty('limit');
      expect(queued).not.toHaveProperty('order_by'); // unsorted table → the worker's default order
      expect(saved).toHaveLength(0);
      expect(trayText(wrapper)).toContain('Soco Product - dashboard.csv');
      expect(calls()).toHaveLength(1);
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
