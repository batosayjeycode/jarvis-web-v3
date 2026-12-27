// SOCO Product: filters (legacy URL format), columns, row display, highlighting and the endpoint contract.
import type { AxiosRequestConfig } from 'axios';
import { QueryPreviewUnsupportedError, type HttpClient } from '@/platform/http';
import { COLUMN_KEYS, columnLabel, TAG_COLUMNS } from '@/features/soco-product/model/columns';
import {
  activeInOptions,
  defaultFilters,
  FILTER_BY_OPTIONS,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
} from '@/features/soco-product/model/filters';
import {
  cellText,
  columns,
  exportRows,
  formatRegistered,
  highlightTerms,
  sortValue,
  type SocoRow,
} from '@/features/soco-product/model/rows';
import {
  defaultOrder,
  ENDPOINT,
  fetchSocoPage,
  parseRow,
  socoSource,
  UnexpectedResponseError,
} from '@/features/soco-product/api/soco-product';

const row = (values: SocoRow['values'] = {}): SocoRow => ({ id: 'c1', values });

describe('filters', () => {
  it('Active In: every channel in Indonesia; Sociolla, Offline and Event suffixed elsewhere (legacy)', () => {
    expect(activeInOptions('id').map((o) => o.value)).toEqual(['sociolla', 'review', 'offline', 'lilla', 'event']);
    expect(activeInOptions('vn')).toEqual([
      { value: 'sociolla_vn', label: 'Sociolla Vn' },
      { value: 'offline_vn', label: 'Offline Vn' },
      { value: 'event_vn', label: 'Event Vn' },
    ]);
  });

  it('defaults to Filter By Level 1 Category and Active In Sociolla of the country', () => {
    expect(defaultFilters('id')).toEqual({
      keywords: [],
      filterBy: 'level_1_category',
      keywordFilter: [],
      activeIn: ['sociolla'],
    });
    expect(defaultFilters('vn').activeIn).toEqual(['sociolla_vn']);
    expect(FILTER_BY_OPTIONS[1]).toEqual({ value: 'level_1a_subcategory', label: 'Level 1 A Subcategory' });
  });

  it('round-trips the legacy URL (JSON lists, Active In as {label,value})', () => {
    const f = {
      keywords: ['serum', "O'Brien"],
      filterBy: 'concern' as const,
      keywordFilter: ['acne'],
      activeIn: ['sociolla', 'lilla'],
    };
    const q = filtersToQuery(f, 'id');
    expect(q).toEqual({
      filter_by: 'concern',
      keyword: '["serum","O\'Brien"]',
      keyword_filter: '["acne"]',
      active_in: '[{"label":"Sociolla","value":"sociolla"},{"label":"Lilla","value":"lilla"}]',
    });
    expect(filtersFromQuery(q, 'id')).toEqual(f);
  });

  it('reads legacy links: single-object Active In, plain values, unknown Filter By and channels dropped', () => {
    expect(filtersFromQuery({ active_in: '{"label":"Review","value":"review"}', t: '1' }, 'id').activeIn).toEqual([
      'review',
    ]);
    expect(filtersFromQuery({ keyword: 'serum', filter_by: 'nope' }, 'id')).toMatchObject({
      keywords: ['serum'],
      filterBy: 'level_1_category',
    });
    expect(filtersFromQuery({ active_in: '["sociolla_vn","review"]' }, 'id').activeIn).toEqual(['review']);
  });

  it('keeps the Active In default only on a URL that was never searched (legacy `t` rule)', () => {
    expect(filtersFromQuery({}, 'id').activeIn).toEqual(['sociolla']);
    expect(filtersFromQuery({ t: '123' }, 'id').activeIn).toEqual([]);
    expect(filtersFromQuery(filtersToQuery({ ...defaultFilters('id'), activeIn: [] }, 'id'), 'id').activeIn).toEqual(
      [],
    );
  });

  it('sends legacy params; empty lists are left out', () => {
    expect(requestParams(defaultFilters('id'))).toEqual({ filter_by: 'level_1_category', active_in: ['sociolla'] });
    expect(requestParams({ keywords: ['a'], filterBy: 'scent', keywordFilter: ['b', 'c'], activeIn: [] })).toEqual({
      filter_by: 'scent',
      keywords: ['a'],
      keyword_filter: ['b', 'c'],
    });
  });
});

describe('columns and rows', () => {
  it('has the legacy columns and startCase headers', () => {
    expect(COLUMN_KEYS).toHaveLength(16 + TAG_COLUMNS.length);
    expect(COLUMN_KEYS.slice(0, 5)).toEqual(['id', 'reference', 'ean13', 'product_name', 'product_attribute']);
    expect(['id', 'ean13', 'sellable_in_offline_store', 'level_2a_product_country_origins'].map(columnLabel)).toEqual([
      'Id',
      'Ean 13',
      'Sellable In Offline Store',
      'Level 2 A Product Country Origins',
    ]);
  });

  it('Freeze pins the first five columns at legacy widths; Unfreeze pins none', () => {
    const pinned = columns(true).filter((c) => c.sticky);
    expect(pinned.map((c) => [c.key, c.width])).toEqual([
      ['id', 75],
      ['reference', 150],
      ['ean13', 150],
      ['product_name', 250],
      ['product_attribute', 200],
    ]);
    expect(columns(false).some((c) => c.sticky)).toBe(false);
    expect(columns(false).every((c) => c.sortable)).toBe(true);
  });

  it('shows flags as Yes / No, reviews with legacy toFixed, the registered time as sent', () => {
    const r = row({
      sellable_in_sociolla: true,
      sellable_in_lilla: false,
      enabled_in_review: null,
      total_review: 1234,
      registered_date: '2024-03-05T14:07:09.000Z',
      product_name: 'Glow Serum',
    });
    expect(cellText(r, 'sellable_in_sociolla')).toBe('Yes');
    expect(cellText(r, 'sellable_in_lilla')).toBe('No');
    expect(cellText(r, 'enabled_in_review')).toBe('');
    expect(cellText(r, 'total_review')).toBe('1.234,00');
    expect(cellText(r, 'registered_date')).toBe('05/Mar/2024 14:07:09');
    expect(cellText(r, 'product_name')).toBe('Glow Serum');
    expect(cellText(r, 'brand')).toBe('');
    expect(formatRegistered('nope')).toBe('');
  });

  it('sorts reviews by value and flags No before Yes', () => {
    expect(sortValue(row({ total_review: '12' }), 'total_review')).toBe(12);
    expect(sortValue(row({ sellable_in_sociolla: false }), 'sellable_in_sociolla')).toBe(0);
    expect(sortValue(row({ enabled_in_review: null }), 'enabled_in_review')).toBeNull();
  });

  it('highlights keywords in the keyword-searched columns and Keyword Filter terms in the Filter By column', () => {
    const applied = { keywords: ['glow'], filterBy: 'concern' as const, keywordFilter: ['acne'], activeIn: [] };
    expect(highlightTerms('product_name', applied)).toEqual(['glow']);
    expect(highlightTerms('tree_categories', applied)).toEqual(['glow']);
    expect(highlightTerms('concern', applied)).toEqual(['acne']);
    expect(highlightTerms('scent', applied)).toEqual([]);
    expect(highlightTerms('product_attribute', applied)).toEqual([]);
    expect(highlightTerms('product_name', null)).toEqual([]);
  });

  it('exports every column with the shown texts', () => {
    const lines = exportRows([row({ id: 7, product_name: 'Glow', sellable_in_sociolla: true })]);
    expect(lines[0]?.slice(0, 4)).toEqual(['Id', 'Reference', 'Ean 13', 'Product Name']);
    expect(lines[1]?.slice(0, 4)).toEqual(['7', '', '', 'Glow']);
    expect(lines[1]?.[7]).toBe('Yes');
  });
});

describe('GET /v2/soco-product-tags', () => {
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
  const params = { filter_by: 'level_1_category' as const, active_in: ['sociolla'] };

  it('asks for a range in the default (unique) order and parses rows', async () => {
    const { http, calls } = fakeHttp({
      data: [
        { id: 1, id_product_attribute: 'a1', product_name: 'Glow', total_review: 3, total_row: '1', extra: { x: 1 } },
      ],
      recordsTotal: 1,
    });
    const page = await fetchSocoPage(http, params, 0, 50, signal);
    expect(calls[0]?.url).toBe(ENDPOINT);
    expect(calls[0]?.params).toEqual({ ...params, skip: 0, limit: 50 });
    expect(page).toEqual({ rows: [{ id: 'a1', values: { id: 1, product_name: 'Glow', total_review: 3 } }], total: 1 });
  });

  it('ranges carry the server sort; chunks are capped at the endpoint maximum; every column sorts on the server', async () => {
    const { http, calls } = fakeHttp({ data: [], recordsTotal: 0 });
    const source = socoSource(http, params);
    await source.range(20, 10, signal, { key: 'brand', direction: 'desc' });
    await source.range(0, 10, signal, null);
    expect(calls[0]?.params).toEqual({ ...params, order_by: 'brand', order_by_type: 'DESC', skip: 20, limit: 10 });
    expect(calls[1]?.params).toEqual({ ...params, skip: 0, limit: 10 });
    expect(source.maxLimit).toBe(10_000);
    expect(source.idOf?.(row())).toBe('c1');
    expect(COLUMN_KEYS.every((key) => source.canSortOnServer?.({ key, direction: 'asc' }))).toBe(true);
    expect(source.canSortOnServer?.({ key: 'total_row', direction: 'asc' })).toBe(false);
  });

  it('restores the endpoint default order (id, then combination) in memory', () => {
    const r = (id: number, combo: string): SocoRow => ({ id: combo, values: { id } });
    const sorted = [r(2, '5'), r(1, '9'), r(1, '10'), r(2, '1')].sort(defaultOrder);
    expect(sorted.map((x) => `${String(x.values.id)}/${x.id}`)).toEqual(['1/9', '1/10', '2/1', '2/5']);
  });

  it('a query preview or a malformed response is an explicit error', async () => {
    await expect(fetchSocoPage(fakeHttp('SELECT 1').http, params, 0, 1, signal)).rejects.toThrow(
      QueryPreviewUnsupportedError,
    );
    await expect(fetchSocoPage(fakeHttp({ rows: [] }).http, params, 0, 1, signal)).rejects.toThrow(
      UnexpectedResponseError,
    );
    expect(() => parseRow({ id: 1 })).toThrow(UnexpectedResponseError);
    expect(parseRow({ id_product_attribute: 5, brand: { bad: 1 } })).toEqual({ id: '5', values: { brand: null } });
  });
});
