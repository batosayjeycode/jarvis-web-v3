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
  pageLabel,
  payloadOf,
  rankDownloads,
  rankVisits,
  sizeRule,
  successRate,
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

  it('payload is the URL query; page labels follow legacy', () => {
    expect(payloadOf('https://jarvis.test/soco?start_date=2026-12-01&brand=a%20b')).toEqual([
      ['start_date', '2026-12-01'],
      ['brand', 'a b'],
    ]);
    expect(payloadOf('https://jarvis.test/home')).toEqual([]);
    expect(pageLabel('https://jarvis.test/google-service?section=audience-overview', true)).toBe(
      'google-service[Section:audience-overview]',
    );
    expect(pageLabel('https://jarvis.test/google-service?section=x', false)).toBe('google-service');
  });

  it('ranks pages: grouped by label, top 10, and how many more', () => {
    const visits = Array.from({ length: 12 }, (_, i) => ({
      url: `https://j.test/p${String(i)}?x=${String(i)}`,
      count: i,
    }));
    visits.push({ url: 'https://j.test/p11?y=1', count: 5 }); // same page as p11
    const r = rankVisits(visits);
    expect(r.rows[0]).toEqual({ url: 'p11', count: 16 });
    expect(r.rows).toHaveLength(10);
    expect(r.others).toBe(2);
    const d = rankDownloads([
      { url: 'https://j.test/a?s=1', success: 5, failed: 0 },
      { url: 'https://j.test/b', success: 1, failed: 2 },
      { url: 'https://j.test/a?s=2', success: 1, failed: 1 },
    ]);
    expect(d.rows).toEqual([
      { url: 'b', success: 1, failed: 2 },
      { url: 'a', success: 6, failed: 1 },
    ]);
  });

  it('success rate: succeeded of all downloads; none is no rate', () => {
    expect(successRate(50, 45)).toEqual({ total: 50, succeeded: 45, failed: 5, percent: 90 });
    expect(successRate(0, 0).percent).toBeNull();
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
      if (c.url === '/user-logs/statistics/url-track') {
        return { success: true, data: [{ _id: 'https://jarvis.test/home', count: 30 }] };
      }
      if (c.url === '/user-logs/statistics/download-csv') {
        return { success: true, data: [{ _id: 'https://jarvis.test/soco', success: 45, failed: 5 }] };
      }
      if (c.url === '/user-logs/count') {
        const f = JSON.parse((c.params as { filter: string }).filter) as Record<string, unknown>;
        const keys = Object.keys(f).sort().join(',');
        if (keys === 'action,created_at' && f.action === 'download_csv') return { success: true, data: 50 };
        if (keys === 'action,created_at,filesize') return { success: true, data: 45 };
        return { success: true, data: logs.length };
      }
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
const field = (w: VueWrapper, label: string) =>
  must(
    w.findAll('.jv-field').find((f) => text(f.find('label').element).startsWith(label)),
    label,
  ).find('input');
const filterParam = (c: InternalAxiosRequestConfig): unknown => JSON.parse((c.params as { filter: string }).filter);

describe('User Logs tab', () => {
  it('opens in v3 with this month filled in and loads nothing until Search', async () => {
    const { wrapper, requests } = await open(PATH);
    expect(wrapper.text()).toContain('Choose a period, then press Search');
    expect((field(wrapper, 'Timestamp From').element as HTMLInputElement).value).toBe('2026-12-01T00:00');
    expect((field(wrapper, 'Timestamp To').element as HTMLInputElement).value).toBe('2026-12-31T23:59');
    expect(requests.filter((r) => r.url?.startsWith('/user-logs') && r.method === 'get')).toHaveLength(0);
  });

  it('Search loads the first 100 logs newest first, their count, and the period summary', async () => {
    const { wrapper, calls, router } = await open(`${PATH}&action=action=url_track`);
    await search(wrapper);
    const period = { $gte: '2026-11-30T17:00:00.000Z', $lte: '2026-12-31T16:59:59.999Z' };
    const list = calls('/user-logs');
    expect(list).toHaveLength(1);
    expect(list[0]?.params).toMatchObject({ sort: '-created_at,-_id', skip: 0, limit: 100 });
    expect(filterParam(must(list[0]))).toEqual({ created_at: period, action: 'url_track' });
    expect(calls('/user-logs/statistics/url-track')[0]?.params).toMatchObject({
      start_date: period.$gte,
      end_date: period.$lte,
    });
    expect(calls('/user-logs/statistics/download-csv')).toHaveLength(1);
    expect(calls('/user-logs/count').map(filterParam)).toEqual(
      expect.arrayContaining([
        { created_at: period, action: 'download_csv' },
        { created_at: period, action: 'download_csv', filesize: { $gt: 1 } },
      ]),
    );
    expect(wrapper.text()).toContain('120 logs');
    expect(wrapper.text()).toContain('100 loaded');
    expect(router.currentRoute.value.query).toMatchObject({ section: 'user-logs', ...PERIOD, action: 'url_track' });
  });

  it('rows: URL links for url_track, the payload from the URL, a link to a recorded file', async () => {
    const { wrapper } = await open(PATH);
    await search(wrapper);
    const first = must(wrapper.findAll('tbody tr')[0]);
    expect(first.find('a').attributes('href')).toBe('https://jarvis.test/soco-dashboard?start_date=2026-12-01&tag=a');
    expect(first.findAll('dt').map((d) => text(d.element))).toEqual(['start_date', 'tag']);
    expect(text(first.element)).toContain('30/Dec/2026 10:00:00');
    const second = must(wrapper.findAll('tbody tr')[1]);
    expect(second.find('a[aria-label="Download the 2,048 KB file"]').attributes('href')).toBe(
      'https://files.test/report.csv',
    );
    expect(must(wrapper.findAll('tbody tr')[2]).find('a').exists()).toBe(false); // view_page: no link
  });

  it('the summary: success rate and both rankings, for the searched period', async () => {
    const { wrapper } = await open(PATH);
    await search(wrapper);
    const summary = text(wrapper.find('.logs-tab__summary').element);
    expect(summary).toContain('01/Dec/2026 00:00 – 31/Dec/2026 23:59');
    expect(summary).toContain('90.0%');
    expect(summary).toContain('45 of 50 downloads produced a file; 5 failed.');
    expect(summary).toContain('Most visited pages (top 1)');
    expect(summary).toContain('CSV downloads by page, most failures first (top 1)');
  });

  it('a failed summary shows its own error; the table still shows', async () => {
    const { wrapper } = await open(PATH, {
      fail: (c) => (c.url?.startsWith('/user-logs/statistics') ? 500 : undefined),
    });
    await search(wrapper);
    expect(wrapper.text()).toContain('120 logs');
    expect(wrapper.find('.logs-tab__summary [role="alert"], .logs-tab__summary .ui-error-state').exists()).toBe(true);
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
