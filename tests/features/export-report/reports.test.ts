// Export Report definitions: which filters each report shows, what it sends, and what blocks an export.
import {
  defaultFilters,
  optionsNeeded,
  problems,
  REPORTS,
  reportOf,
  requestParams,
  roleKeyOf,
  shows,
  type ReportFilters,
} from '@/features/export-report/model/reports';
import { fileProblem, uniqueName, uploadCsv, UploadError } from '@/features/export-report/api/export-report';
import { must } from '../../helpers/must';

const base = defaultFilters('2026-12-28');
const report = (key: string) => must(reportOf(key), key);
const with_ = (change: Partial<ReportFilters>): ReportFilters => ({ ...base, ...change });
const STORES = [
  { id: 7, id_store: 'm7' },
  { id: 9, id_store: 'm9' },
];

describe('reports', () => {
  it('offers the 10 live reports with unique keys and legacy permissions', () => {
    expect(REPORTS).toHaveLength(10);
    expect(new Set(REPORTS.map((r) => r.key)).size).toBe(10);
    expect(roleKeyOf(report('automation-query'))).toBe('all-sociolla.export-report-user-purchase-certain-brand');
    expect(report('automation-query-gwp').fileName).toBe('Export Report - Automation Query Gwp');
    expect(report('cart-product-log-delete')).toMatchObject({ format: 'xlsx', fileName: 'Cart Product Log - Delete' });
    expect(reportOf('nope')).toBeUndefined();
  });

  it('defaults to this month so far', () => {
    expect(base).toMatchObject({ start: '2026-12-01', end: '2026-12-28', valueType: 'valid', area: 'city' });
  });
});

describe('requestParams sends only what each endpoint reads', () => {
  it('User Purchase Certain Brand: dates and brand Mongo ids', () => {
    expect(requestParams(report('automation-query'), with_({ brands: ['b1'], platforms: ['x'] }), [])).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      brands: ['b1'],
    });
  });

  it('GWP Order sends store Mongo ids only with an offline store platform', () => {
    const gwp = report('automation-query-gwp');
    const online = with_({ platforms: ['sociolla_web'], stores: ['7'], orderTypes: ['Normal'] });
    expect(shows(gwp, 'stores', online)).toBe(false);
    expect(requestParams(gwp, online, STORES)).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      platform: ['sociolla_web'],
      order_type: ['Normal'],
      value_type: 'valid',
    });
    const offline = with_({ platforms: ['sociolla_offline_store'], stores: ['9'], valueType: 'net' });
    expect(requestParams(gwp, offline, STORES)).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      platform: ['sociolla_offline_store'],
      store: ['m9'],
      value_type: 'net',
    });
  });

  it('Search Report sends Period Type only with Per Period', () => {
    const search = report('automation-query-search-keyword');
    expect(requestParams(search, with_({ searchFileType: 'total by platform', periodType: 'daily' }), [])).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      file_type: 'total by platform',
    });
    expect(
      requestParams(
        search,
        with_({ searchFileType: 'per period', periodType: 'monthly', trackerSources: ['soco'] }),
        [],
      ),
    ).toMatchObject({ file_type: 'per period', period_type: 'monthly', source: ['soco'] });
  });

  it('Top SKU sends the chosen area’s places and the number of SKU', () => {
    const top = report('automation-query-top-sku');
    const f = with_({ area: 'province', cities: ['1'], provinces: ['31'], numberOfSku: ' 50 ' });
    expect(requestParams(top, f, [])).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      area: 'province',
      province: ['31'],
      number_of_sku: 50,
      value_type: 'valid',
      value_mode: 'before-discount',
    });
    expect(requestParams(top, base, [])).not.toHaveProperty('number_of_sku');
  });

  it('the store logs send store Mongo ids; Cart Product Log - Delete sends dates only', () => {
    expect(requestParams(report('offline-order-price-log'), with_({ stores: ['7'] }), STORES)).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      store_mongoid: ['m7'],
    });
    expect(requestParams(report('cart-product-log-delete'), with_({ stores: ['7'], brands: ['b'] }), STORES)).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
    });
  });

  it('Check User Review sends the uploaded file’s key', () => {
    const f = with_({ reviewFile: { key: 'uploads/users-ab12.csv', name: 'users.csv' }, reviewKeywords: ['serum'] });
    expect(requestParams(report('automation-query-check-user-review'), f, [])).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      identifier: 'id',
      review_type: 'reference',
      keywords: ['serum'],
      filename: 'uploads/users-ab12.csv',
    });
  });
});

describe('problems', () => {
  it('requires the freebies id, the users file and a valid number of SKU', () => {
    expect(problems(report('automation-query-socobox'), base)).toHaveProperty('freebiesId');
    expect(problems(report('automation-query-socobox'), with_({ freebiesId: ' 12 ' }))).toEqual({});
    expect(problems(report('automation-query-check-user-review'), base)).toHaveProperty('reviewFile');
    expect(problems(report('automation-query-top-sku'), with_({ numberOfSku: '0' }))).toHaveProperty('numberOfSku');
    expect(problems(report('automation-query-top-sku'), with_({ numberOfSku: '2.5' }))).toHaveProperty('numberOfSku');
    expect(problems(report('automation-query-top-sku'), base)).toEqual({});
    expect(problems(report('cart-product-log-delete'), with_({ start: '' }))).toHaveProperty('period');
  });
});

describe('option lists load only for the chosen report', () => {
  it('lists what each report needs', () => {
    expect([...optionsNeeded(undefined)]).toEqual([]);
    expect([...optionsNeeded(report('cart-product-log-delete'))]).toEqual([]);
    expect([...optionsNeeded(report('automation-query-top-sku'))].sort()).toEqual(['places', 'platforms']);
    expect([...optionsNeeded(report('automation-query-gwp'))].sort()).toEqual(['orderTypes', 'platforms', 'stores']);
  });
});

describe('upload helpers', () => {
  it('keeps the extension in the unique name', () => {
    expect(uniqueName('users list.csv', 'ab12')).toBe('users list-ab12.csv');
    expect(uniqueName('users', 'ab12')).toBe('users-ab12');
  });

  it('accepts CSV files up to 150 MB', () => {
    const file = (name: string, type: string, size = 10) => {
      const f = new File(['x'], name, { type });
      Object.defineProperty(f, 'size', { value: size });
      return f;
    };
    expect(fileProblem(file('a.csv', 'text/csv'))).toBeNull();
    expect(fileProblem(file('a.csv', ''))).toBeNull();
    expect(fileProblem(file('a.pdf', 'application/pdf'))).toBe('Choose a .csv file.');
    expect(fileProblem(file('a.csv', 'text/csv', 151_000_000))).toBe('The file is larger than 150 MB.');
  });
});

describe('uploadCsv', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const csv = () => new File(['email\nu@example.test'], 'users.csv', { type: 'text/csv' });

  it('signs the upload, PUTs the file to storage and answers its storage key', async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.startsWith('https://soco.test/pre-signed-url'))
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { url: 'https://bucket.test/uploads/users%20x-1.csv', signedUrl: 'https://bucket.test/put?sig=1' },
            }),
          ),
        );
      expect(init?.method).toBe('PUT');
      return Promise.resolve(new Response(null, { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(uploadCsv('https://soco.test/', csv())).resolves.toBe('uploads/users x-1.csv');
    const signUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(signUrl.pathname).toBe('/pre-signed-url');
    expect(signUrl.searchParams.get('fileName')).toMatch(/^users-[0-9a-f]{12}\.csv$/);
    expect(signUrl.searchParams.get('contentType')).toBe('text/csv');
    expect(fetchMock.mock.calls[1]?.[0]).toBe('https://bucket.test/put?sig=1');
  });

  it('fails clearly when uploads are not set up, the file is wrong or storage refuses it', async () => {
    await expect(uploadCsv('', csv())).rejects.toBeInstanceOf(UploadError);
    await expect(uploadCsv('https://soco.test', new File(['x'], 'a.pdf', { type: 'application/pdf' }))).rejects.toThrow(
      'Choose a .csv file.',
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('nope', { status: 500 }))),
    );
    await expect(uploadCsv('https://soco.test', csv())).rejects.toThrow('The upload could not be prepared.');
  });
});
