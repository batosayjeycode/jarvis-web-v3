// Product Wishlist rules: filters ↔ URL ↔ request, row parsing and display, the endpoint as a chunked source.
import type { AxiosRequestConfig } from 'axios';
import { QueryPreviewUnsupportedError, type HttpClient } from '@/platform/http';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
} from '@/features/product-wishlist/model/filters';
import { cellText, columns, exportRows, highlightTerms, sortValue } from '@/features/product-wishlist/model/rows';
import {
  ENDPOINT,
  fetchWishlistPage,
  LOAD_WINDOW,
  parseRow,
  REQUEST_LIMIT,
  UnexpectedResponseError,
  wishlistSource,
} from '@/features/product-wishlist/api/wishlist';

describe('filters', () => {
  const defaults = defaultFilters('2026-12-27');

  it('default period: the first of the current month to today (legacy startDateMonth)', () => {
    expect(defaults).toEqual({ start: '2026-12-01', end: '2026-12-27', keyword: '' });
    expect(defaultFilters('2026-03-01')).toEqual({ start: '2026-03-01', end: '2026-03-01', keyword: '' });
  });

  it('reads the legacy URL keys; a missing, malformed or reversed period keeps the default', () => {
    expect(filtersFromQuery({ start_date: '2026-11-01', end_date: '2026-11-02', keyword: 'serum' }, defaults)).toEqual({
      start: '2026-11-01',
      end: '2026-11-02',
      keyword: 'serum',
    });
    expect(filtersFromQuery({ start_date: '2026-11-03', end_date: '2026-11-02' }, defaults)).toEqual(defaults);
    expect(filtersFromQuery({ start_date: '2026-13-01', end_date: '2026-13-02' }, defaults)).toEqual(defaults);
    expect(filtersFromQuery({ start_date: '2026-11-01' }, defaults)).toEqual(defaults);
    expect(filtersFromQuery({ keyword: ['a', 'b'] }, defaults).keyword).toBe('a');
  });

  it('writes the URL and the request like legacy pickBy(identity): no empty keyword', () => {
    const f = { start: '2026-11-01', end: '2026-11-02', keyword: '  ' };
    expect(filtersToQuery(f)).toEqual({ start_date: '2026-11-01', end_date: '2026-11-02' });
    expect(requestParams(f)).toEqual({ start_date: '2026-11-01', end_date: '2026-11-02' });
    expect(requestParams({ ...f, keyword: ' glow ' })).toEqual({
      start_date: '2026-11-01',
      end_date: '2026-11-02',
      keyword: 'glow',
    });
  });
});

describe('rows', () => {
  const row = parseRow({
    reference: 'SOC-1',
    product_name: 'Glow Serum',
    product_attribute: null,
    brand: 'Brand A',
    product_isactive: 1,
    total_wishlist: '1234',
    total_rows: '9',
  });

  it('keeps the five legacy columns, shown as sent; the grouping columns identify the row', () => {
    expect(columns().map((c) => c.label)).toEqual([
      'Reference',
      'Product Name',
      'Product Attribute',
      'Brand',
      'Total Wishlist',
    ]);
    expect(columns().map((c) => cellText(row, c.key))).toEqual(['SOC-1', 'Glow Serum', '', 'Brand A', '1234']);
    expect(row.id).toBe(JSON.stringify(['SOC-1', 'Glow Serum', null, 'Brand A']));
    expect(parseRow({ ...row.values, product_attribute: '30ml' }).id).not.toBe(row.id);
  });

  it('sorts the count by value; exports a header and the shown text', () => {
    expect(sortValue(row, 'total_wishlist')).toBe(1234);
    expect(sortValue(row, 'brand')).toBe('Brand A');
    expect(exportRows([row])).toEqual([
      ['Reference', 'Product Name', 'Product Attribute', 'Brand', 'Total Wishlist'],
      ['SOC-1', 'Glow Serum', '', 'Brand A', '1234'],
    ]);
  });

  it('highlights the searched keyword as one phrase; nothing before a search or for a blank keyword', () => {
    expect(highlightTerms({ keyword: ' glow serum ' })).toEqual(['glow serum']);
    expect(highlightTerms({ keyword: '  ' })).toEqual([]);
    expect(highlightTerms(null)).toEqual([]);
  });

  it('a row without its count is an unexpected response, not a blank cell', () => {
    expect(() => parseRow({ reference: 'x' })).toThrow(UnexpectedResponseError);
  });
});

describe('endpoint', () => {
  function fakeHttp(body: unknown) {
    const calls: AxiosRequestConfig[] = [];
    const http = {
      get: (url: string, config: AxiosRequestConfig) => {
        calls.push({ ...config, url });
        return Promise.resolve({ data: { data: body } });
      },
    } as unknown as HttpClient;
    return { http, calls };
  }
  const signal = new AbortController().signal;
  const params = { start_date: '2026-11-01', end_date: '2026-11-02', keyword: 'glow' };

  it('asks for a load-all window: limit 10 for the core check, is_no_limit, no order; reads recordsTotal as a number', async () => {
    const { http, calls } = fakeHttp({ data: [{ reference: 'a', total_wishlist: 3 }], recordsTotal: '7' });
    const page = await fetchWishlistPage(http, params, 10_000, signal);
    expect(calls[0]?.url).toBe(ENDPOINT);
    expect(calls[0]?.params).toEqual({ ...params, skip: 10_000, limit: 10, is_no_limit: true });
    expect(page.total).toBe(7);
    expect(page.rows[0]?.values.total_wishlist).toBe(3);
  });

  it('nothing matching (recordsTotal 0) is an empty page', async () => {
    const page = await fetchWishlistPage(fakeHttp({ data: [], recordsTotal: 0 }).http, params, 0, signal);
    expect(page).toEqual({ rows: [], total: 0 });
  });

  it('a query preview or a malformed response fails loudly', async () => {
    await expect(fetchWishlistPage(fakeHttp('SELECT 1').http, params, 0, signal)).rejects.toThrow(
      QueryPreviewUnsupportedError,
    );
    await expect(fetchWishlistPage(fakeHttp({ rows: [] }).http, params, 0, signal)).rejects.toThrow(
      UnexpectedResponseError,
    );
  });

  it('as a source: 10,000-row windows whatever DATA_CHUNK_SIZE says; no server sort, no maxLimit', () => {
    const source = wishlistSource(fakeHttp({}).http, params);
    expect([REQUEST_LIMIT, LOAD_WINDOW, source.window]).toEqual([10, 10_000, 10_000]);
    expect(source.maxLimit).toBeUndefined();
    expect(source.canSortOnServer).toBeUndefined();
  });
});
