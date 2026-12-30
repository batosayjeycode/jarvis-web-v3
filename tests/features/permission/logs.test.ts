// General Config > Permission > User Logs: model rules, and the tab through the real app.
import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { confirmExport, isExportRequest, queuedExport } from '../../helpers/export-dialog';
import { sessionNamed } from '../../fixtures/sessions';
import {
  actionFromUrl,
  defaultLogValues,
  logsFilterOf,
  logsInvalidReason,
  payloadOf,
  sizeRule,
  pagePath,
} from '@/features/permission/model/logs';
import { logSortParam } from '@/features/permission/api/permission';
import { valuesFromQuery } from '@/features/permission/model/filters';
import { LOG_FILTERS } from '@/features/permission/model/logs';

enableAutoUnmount(afterEach);
const TZ = 'Asia/Jakarta';
const NOW = new Date('2026-12-31T03:00:00.000Z'); // 10:00 in Jakarta
const PERIOD = { created_at_date_from: '2026-12-01T00:00', created_at_date_to: '2026-12-31T23:59' };

describe('User Logs model', () => {
  it('the form starts at this month in the country zone: the 1st 00:00 to today 23:59', () => {
    expect(defaultLogValues(NOW, TZ)).toEqual(PERIOD);
    // 20:00 UTC on 31 Dec is already 1 Jan in Jakarta.
    expect(defaultLogValues(new Date('2026-12-31T20:00:00.000Z'), TZ)).toEqual({
      created_at_date_from: '2027-01-01T00:00',
      created_at_date_to: '2027-01-01T23:59',
    });
  });

  it('maps a legacy Action text onto the choice', () => {
    expect(actionFromUrl('download_csv')).toBe('download_csv');
    expect(actionFromUrl('action=url_track')).toBe('url_track');
    expect(actionFromUrl('track')).toBe('url_track');
    expect(actionFromUrl('download')).toBe(''); // two actions match: no filter
    expect(actionFromUrl('nope')).toBe('');
  });

  it('reads legacy datetime URL values and plain days', () => {
    const v = valuesFromQuery(LOG_FILTERS, {
      created_at_date_from: '2026-12-02 08:30:00',
      created_at_date_to: '2026-12-03',
      action: 'action=download_csv',
    });
    expect(v).toMatchObject({
      created_at_date_from: '2026-12-02T08:30',
      created_at_date_to: '2026-12-03T23:59',
      action: 'download_csv',
    });
  });

  it('the size rule: < and > before a positive number, otherwise exact', () => {
    expect(sizeRule('<100')).toEqual({ ok: true, value: { $lt: 100 } });
    expect(sizeRule('> 2,000')).toEqual({ ok: true, value: { $gt: 2000 } });
    expect(sizeRule('0')).toEqual({ ok: true, value: 0 });
    expect(sizeRule('<0')).toEqual({ ok: true, value: 0 });
    expect(sizeRule('big')).toEqual({ ok: false, reason: 'CSV Download Size must contain a number.' });
  });

  it('validates: timestamp required, size needs a download action', () => {
    expect(logsInvalidReason({ created_at_date_from: '', created_at_date_to: '' })).toBe(
      'Timestamp From and To are required.',
    );
    expect(logsInvalidReason({ ...PERIOD, filesize: '<100' })).toBe(
      'To filter by CSV Download Size, choose a download Action first.',
    );
    expect(logsInvalidReason({ ...PERIOD, filesize: '<100', action: 'pre_download_csv' })).toBeNull();
    expect(logsInvalidReason({ ...PERIOD, filesize: 'x', action: 'download_csv' })).toBe(
      'CSV Download Size must contain a number.',
    );
  });

  it('builds the filter: minute range in the country zone, exact action, size rule', () => {
    expect(logsFilterOf({ ...PERIOD, action: 'download_csv', filesize: '>10', user_role: 'Ad' }, TZ)).toEqual({
      created_at: { $gte: '2026-11-30T17:00:00.000Z', $lte: '2026-12-31T16:59:59.999Z' },
      action: 'download_csv',
      user_role: { $regex: 'ad', $options: 'i' },
      filesize: { $gt: 10 },
    });
  });

  it('sorts on the server with _id as tie-breaker; newest first by default', () => {
    expect(logSortParam(null)).toBe('-created_at,-_id');
    expect(logSortParam({ key: 'filesize', direction: 'asc' })).toBe('filesize,_id');
    expect(logSortParam({ key: 'payload', direction: 'asc' })).toBe('-created_at,-_id');
  });

  it('the table shows the page path only', () => {
    expect(pagePath('https://jarvis.test/soco/review?brand=a#top')).toBe('/soco/review');
    expect(pagePath('https://jarvis.test/b2c%20x/list')).toBe('/b2c x/list');
    expect(pagePath('https://jarvis.test/?a=1')).toBe('jarvis.test');
    expect(pagePath('/relative?a=1')).toBe('/relative');
  });

  it('payload is the URL query', () => {
    expect(payloadOf('https://jarvis.test/soco?start_date=2026-12-01&brand=a%20b')).toEqual([
      ['start_date', '2026-12-01'],
      ['brand', 'a b'],
    ]);
    expect(payloadOf('https://jarvis.test/home')).toEqual([]);
  });
});

// ---- The tab through the real app ----

const PATH = '/general-config/permission?section=user-logs';
function sessionWith(perms: Record<string, Record<string, string>>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const rest = Object.fromEntries(
    Object.entries(admin.role_permission).filter(([k]) => !k.startsWith('general-config.')),
  );
  return { ...admin, role_permission: { ...rest, ...perms }, country_code: [{ code: 'id' }] };
}
const READ = { 'general-config.user-logs': { read: '1' } };
const EXPORT = { 'general-config.user-logs': { read: '1', 'export-data': '1' } };

const logs = Array.from({ length: 120 }, (_, i) => ({
  _id: `l${String(i + 1)}`,
  created_at: '2026-12-30T03:00:00.000Z',
  user_name: `User ${String(i + 1)}`,
  user_role: 'Admin',
  action: i === 0 ? 'url_track' : i === 1 ? 'download_csv' : 'view_page',
  url: i === 0 ? 'https://jarvis.test/soco-dashboard?start_date=2026-12-01&tag=a' : 'https://jarvis.test/home',
  filesize: i === 1 ? 2048 : 0,
  fileurl: i === 1 ? 'https://files.test/report.csv' : '',
}));

async function open(path: string, opts: { perms?: object; fail?: StartOptions['fail'] } = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith((opts.perms ?? EXPORT) as Record<string, Record<string, string>>),
    respond: (c: InternalAxiosRequestConfig) => {
      if (isExportRequest(c)) return queuedExport('User Logs.csv');
      if (c.url === '/v2/check-permission') return { success: true };
      if (c.url === '/user-logs/count') return { success: true, data: logs.length };
      if (c.url === '/user-logs') {
        const p = c.params as { skip: number; limit: number };
        return { success: true, data: logs.slice(p.skip, p.skip + p.limit) };
      }
      return undefined;
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
  });
  await settle();
  const calls = (url: string) => app.requests.filter((r) => r.url === url && !isExportRequest(r));
  return { ...app, calls };
}
afterEach(() => {
  vi.useRealTimers();
});

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await flushPromises();
}
async function search(w: VueWrapper): Promise<void> {
  await w.find('form.tab-filters').trigger('submit');
  await settle();
}
const filterParam = (c: InternalAxiosRequestConfig): unknown => JSON.parse((c.params as { filter: string }).filter);

describe('User Logs tab', () => {
  it('opens in v3 with this month filled in and loads nothing until Search', async () => {
    const { wrapper, requests } = await open(PATH);
    expect(wrapper.text()).toContain('Choose a period, then press Search');
    // The shared period picker, with times: this month's first day 00:00 to today 23:59.
    const picker = must(
      wrapper.findAll('.jv-field').find((f) => text(f.find('label').element).startsWith('Timestamp')),
      'Timestamp field',
    ).find('button');
    expect(text(picker.element)).toBe('01/Dec/2026 00:00 – 31/Dec/2026 23:59');
    expect(requests.filter((r) => r.url?.startsWith('/user-logs') && r.method === 'get')).toHaveLength(0);
  });

  it('Search loads the first 100 logs newest first and their count, nothing else', async () => {
    const app = await open(`${PATH}&action=action=url_track`);
    const { wrapper, calls, router } = app;
    await search(wrapper);
    const period = { $gte: '2026-11-30T17:00:00.000Z', $lte: '2026-12-31T16:59:59.999Z' };
    const list = calls('/user-logs');
    expect(list).toHaveLength(1);
    expect(list[0]?.params).toMatchObject({ sort: '-created_at,-_id', skip: 0, limit: 100 });
    expect(filterParam(must(list[0]))).toEqual({ created_at: period, action: 'url_track' });
    expect(calls('/user-logs/count').map(filterParam)).toEqual([{ created_at: period, action: 'url_track' }]);
    expect(app.requests.some((r) => r.url?.startsWith('/user-logs/statistics'))).toBe(false);
    expect(wrapper.text()).not.toContain('Summary of the period');
    expect(wrapper.text()).toContain('120 logs');
    expect(wrapper.text()).toContain('100 loaded');
    expect(router.currentRoute.value.query).toMatchObject({ section: 'user-logs', ...PERIOD, action: 'url_track' });
  });

  it('rows: URL links for url_track, the payload from the URL, a link to a recorded file', async () => {
    const { wrapper } = await open(PATH);
    await search(wrapper);
    const first = must(wrapper.findAll('tbody tr')[0]);
    // The page path only; the full URL and its parameters open under the row.
    const link = first.find('a');
    expect(link.attributes('href')).toBe('https://jarvis.test/soco-dashboard?start_date=2026-12-01&tag=a');
    expect(text(link.element)).toBe('/soco-dashboard');
    expect(wrapper.findAll('thead th').map((h) => text(h.element))).not.toContain('Payload');
    // The toggle sits in the URL Accessed cell, before the path; there is no separate details column.
    const urlCell = must(first.findAll('td').find((c) => c.text().includes('/soco-dashboard')));
    const toggle = urlCell.find('.ui-table__expander > button.ui-table__toggle');
    expect(first.find('.ui-table__toggle-cell').exists()).toBe(false);
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(toggle.attributes('aria-label')).toMatch(/^Details for /);
    await toggle.trigger('click');
    await settle();
    expect(toggle.attributes('aria-expanded')).toBe('true');
    const detail = wrapper.find(`#${must(toggle.attributes('aria-controls'))}`);
    expect(text(detail.find('.logs-detail__url').element)).toBe(
      'https://jarvis.test/soco-dashboard?start_date=2026-12-01&tag=a',
    );
    expect(detail.findAll('dt').map((d) => text(d.element))).toEqual(['start_date', 'tag']);
    expect(detail.findAll('dd').map((d) => text(d.element))).toEqual(['2026-12-01', 'a']);
    expect(detail.find('a').text()).toBe('Open page');
    // Copy URL puts the full URL on the clipboard and says so.
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await must(detail.findAll('button').find((b) => b.text().includes('Copy URL'))).trigger('click');
    await settle();
    expect(writeText).toHaveBeenCalledWith('https://jarvis.test/soco-dashboard?start_date=2026-12-01&tag=a');
    expect(detail.text()).toContain('Copied');
    await toggle.trigger('click');
    await settle();
    expect(wrapper.find('.ui-table__detail').exists()).toBe(false);
    expect(text(first.element)).toContain('30/Dec/2026 10:00:00');
    const second = must(wrapper.findAll('tbody tr')[1]);
    expect(second.find('a[aria-label="Download the 2,048 KB file"]').attributes('href')).toBe(
      'https://files.test/report.csv',
    );
    expect(must(wrapper.findAll('tbody tr')[2]).find('a').exists()).toBe(false); // view_page: no link
  });

  it('Expand all opens every row on the page, Collapse all closes them; paging closes them too', async () => {
    const { wrapper } = await open(PATH);
    await search(wrapper);
    const button = (label: string) => must(wrapper.findAll('.logs-tab__tools button').find((b) => b.text() === label));
    expect(button('Collapse all').attributes('disabled')).toBeDefined();
    await button('Expand all').trigger('click');
    await settle();
    expect(wrapper.findAll('.ui-table__detail')).toHaveLength(10);
    expect(wrapper.findAll('button.ui-table__toggle[aria-expanded="true"]')).toHaveLength(10);
    expect(button('Expand all').attributes('disabled')).toBeDefined();
    await button('Collapse all').trigger('click');
    await settle();
    expect(wrapper.findAll('.ui-table__detail')).toHaveLength(0);
    await button('Expand all').trigger('click');
    await settle();
    await must(wrapper.findAll('.ui-pagination button').find((b) => b.text().includes('Next'))).trigger('click');
    await settle();
    expect(wrapper.findAll('.ui-table__detail')).toHaveLength(0);
    expect(button('Collapse all').attributes('disabled')).toBeDefined();
  });

  it('an invalid size filter is reported and nothing is requested', async () => {
    const { wrapper, calls, session } = await open(`${PATH}&filesize=<100`);
    await search(wrapper);
    expect(calls('/user-logs')).toHaveLength(0);
    expect(session.toasts.map((t) => t.message)).toContain(
      'To filter by CSV Download Size, choose a download Action first.',
    );
  });

  it('a column sort is one request in that order', async () => {
    const { wrapper, calls } = await open(PATH);
    await search(wrapper);
    await must(
      wrapper.findAll('th button').find((b) => text(b.element).startsWith('User Name')),
      'User Name header',
    ).trigger('click');
    await settle();
    expect(calls('/user-logs').map((r) => r.params as { sort: string; skip: number })).toEqual([
      expect.objectContaining({ sort: '-created_at,-_id', skip: 0 }),
      expect.objectContaining({ sort: 'user_name,_id', skip: 0 }),
    ]);
    expect(wrapper.findAll('th button').some((b) => text(b.element).startsWith('Payload'))).toBe(false);
  });

  it('CSV needs export-data and queues the legacy background export, newest first', async () => {
    const readOnly = await open(PATH, { perms: READ });
    await search(readOnly.wrapper);
    expect(readOnly.wrapper.findAll('button').some((b) => text(b.element) === 'CSV')).toBe(false);
    readOnly.wrapper.unmount();

    const { wrapper, requests } = await open(PATH);
    await search(wrapper);
    await must(wrapper.findAll('button').find((b) => text(b.element) === 'CSV')).trigger('click');
    await settle();
    await confirmExport();
    expect(must(requests.find((r) => r.url === '/v2/check-permission')).params).toMatchObject({
      permission: 'general-config.user-logs',
      action: 'export-data',
    });
    const exported = must(requests.find(isExportRequest));
    expect(exported.params).toMatchObject({ sort: '-created_at', send_to_worker: true });
    expect(filterParam(exported)).toEqual({
      created_at: { $gte: '2026-11-30T17:00:00.000Z', $lte: '2026-12-31T16:59:59.999Z' },
    });
  });
});
