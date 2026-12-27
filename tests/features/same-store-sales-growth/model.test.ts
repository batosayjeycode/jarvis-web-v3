// Same Store Sales Growth: year filter, column filters, row display and the endpoint contract.
import type { AxiosRequestConfig } from 'axios';
import { QueryPreviewUnsupportedError, type HttpClient } from '@/platform/http';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  MAX_YEARS,
  requestParams,
  validateFilters,
  yearsOf,
} from '@/features/same-store-sales-growth/model/filters';
import { applyRefine, emptyRefine, isRefined, refineFromQuery } from '@/features/same-store-sales-growth/model/refine';
import {
  cellText,
  columns,
  exportRows,
  formatOpeningDate,
  openingDay,
  sortValue,
  type SssgRow,
} from '@/features/same-store-sales-growth/model/rows';
import {
  ENDPOINT,
  fetchSssgPage,
  LOAD_WINDOW,
  parseRow,
  REQUEST_LIMIT,
  sssgSource,
  UnexpectedResponseError,
} from '@/features/same-store-sales-growth/api/sssg';

const row = (over: Partial<SssgRow> = {}): SssgRow => ({
  id: 'a1',
  store_id: 'a1',
  store_name: 'Sociolla PIM (PIM)',
  opening_date: '2020-01-15T00:00:00.000Z',
  country: 'Indonesia',
  is_active: 'Yes',
  comp: { 2024: true, 2025: false, 2026: true },
  ...over,
});

describe('year range', () => {
  it('defaults to the current year and the two before it (legacy)', () => {
    expect(defaultFilters('2026-12-27')).toEqual({ startYear: '2024', endYear: '2026' });
  });

  it('reads and writes the legacy URL keys', () => {
    const d = defaultFilters('2026-12-27');
    expect(filtersFromQuery({ start_year: '2020', end_year: '2022', t: '1' }, d)).toEqual({
      startYear: '2020',
      endYear: '2022',
    });
    expect(filtersFromQuery({}, d)).toEqual(d);
    expect(filtersToQuery({ startYear: ' 2020 ', endYear: '' })).toEqual({ start_year: '2020' });
    expect(requestParams({ startYear: '2020 ', endYear: '2022' })).toEqual({ start_year: '2020', end_year: '2022' });
  });

  it('accepts only 4-digit years, in order, at most MAX_YEARS', () => {
    expect(validateFilters({ startYear: '2024', endYear: '2026' })).toEqual({});
    expect(validateFilters({ startYear: '2026', endYear: '2026' })).toEqual({});
    expect(validateFilters({ startYear: '', endYear: '20' })).toEqual({
      startYear: 'Enter a 4-digit year.',
      endYear: 'Enter a 4-digit year.',
    });
    expect(validateFilters({ startYear: '2026', endYear: '2024' }).endYear).toMatch(/same as or after/);
    expect(validateFilters({ startYear: '1026', endYear: '2026' }).endYear).toBe(`Choose at most ${MAX_YEARS} years.`);
    expect(yearsOf({ startYear: '2024', endYear: '2026' })).toEqual([2024, 2025, 2026]);
  });
});

describe('rows', () => {
  it('has legacy headers with one comp column per searched year', () => {
    expect(columns([2025, 2026]).map((c) => c.label)).toEqual([
      'Store Id',
      'Store Name',
      'Opening Date',
      'Country',
      'Is Active',
      'Comp Store 2025',
      'Comp Store 2026',
    ]);
  });

  it('formats the opening date like legacy formatdate(DD/MMM/YYYY): UTC, English months', () => {
    expect(formatOpeningDate('2020-01-15T00:00:00.000Z')).toBe('15/Jan/2020');
    expect(formatOpeningDate('2019-12-31T17:00:00.000Z')).toBe('31/Dec/2019');
    expect(formatOpeningDate(null)).toBe('');
    expect(formatOpeningDate('not a date')).toBe('');
    expect(openingDay('2019-12-31T17:00:00.000Z')).toBe('2019-12-31');
  });

  it('shows comp flags as Yes / No and sorts them No first', () => {
    const r = row();
    expect(cellText(r, 'comp_2024')).toBe('Yes');
    expect(cellText(r, 'comp_2025')).toBe('No');
    expect(cellText(r, 'comp_1999')).toBe('No');
    expect(sortValue(r, 'comp_2025')).toBe(0);
    expect(sortValue(r, 'opening_date')).toBe('2020-01-15T00:00:00.000Z');
    expect(sortValue(r, 'store_name')).toBe('Sociolla PIM (PIM)');
  });

  it('exports the rows as shown, header first', () => {
    expect(exportRows([row()], [2025, 2026])).toEqual([
      ['Store Id', 'Store Name', 'Opening Date', 'Country', 'Is Active', 'Comp Store 2025', 'Comp Store 2026'],
      ['a1', 'Sociolla PIM (PIM)', '15/Jan/2020', 'Indonesia', 'Yes', 'No', 'Yes'],
    ]);
  });
});

describe('column filters', () => {
  const rows = [
    row(),
    row({
      id: 'b2',
      store_id: 'b2',
      store_name: 'Sociolla Kokas (KOKAS)',
      is_active: 'No',
      comp: { 2024: true, 2025: true, 2026: true },
    }),
    row({
      id: 'c3',
      store_id: 'c3',
      store_name: 'Lilla Hanoi (HN)',
      country: 'Vietnam',
      opening_date: null,
      comp: { 2024: false, 2025: true, 2026: false },
    }),
  ];
  const years = [2024, 2025, 2026];
  const ids = (r: SssgRow[] | readonly SssgRow[]) => r.map((x) => x.id);

  it('reads the legacy table-search keys from an old link', () => {
    expect(
      refineFromQuery({
        store_name: 'pim',
        opening_start_date: '2020-01-01',
        opening_end_date: '2020-12-31',
        is_active: 'true',
        comp_2025: 'true',
        comp_2024: 'true',
        comp_2026: '',
      }),
    ).toEqual({
      storeId: '',
      storeName: 'pim',
      country: '',
      openingFrom: '2020-01-01',
      openingTo: '2020-12-31',
      activeOnly: true,
      compYears: [2024, 2025],
    });
    // Either end may be open, as in legacy; malformed dates are ignored.
    expect(refineFromQuery({ opening_start_date: '2020-01-01', opening_end_date: 'x' })).toMatchObject({
      openingFrom: '2020-01-01',
      openingTo: '',
    });
  });

  it('nothing set returns the same array (no page reset, no copy)', () => {
    expect(isRefined(emptyRefine())).toBe(false);
    expect(applyRefine(rows, emptyRefine(), years)).toBe(rows);
  });

  it('matches like the API: contains (any case), dates inclusive, active = Yes, comp in every checked year', () => {
    const f = emptyRefine();
    expect(ids(applyRefine(rows, { ...f, storeName: ' KOKAS ' }, years))).toEqual(['b2']);
    expect(ids(applyRefine(rows, { ...f, storeId: 'C' }, years))).toEqual(['c3']);
    expect(ids(applyRefine(rows, { ...f, country: 'viet' }, years))).toEqual(['c3']);
    expect(ids(applyRefine(rows, { ...f, activeOnly: true }, years))).toEqual(['a1', 'c3']);
    expect(ids(applyRefine(rows, { ...f, openingFrom: '2020-01-15', openingTo: '2020-01-15' }, years))).toEqual([
      'a1',
      'b2',
    ]);
    expect(ids(applyRefine(rows, { ...f, openingFrom: '2020-01-16' }, years))).toEqual([]);
    expect(ids(applyRefine(rows, { ...f, openingTo: '2020-01-15' }, years))).toEqual(['a1', 'b2']);
    expect(ids(applyRefine(rows, { ...f, compYears: [2024, 2025] }, years))).toEqual(['b2']);
    // A checked year outside the searched range is ignored.
    expect(ids(applyRefine(rows, { ...f, compYears: [2019] }, years))).toEqual(['a1', 'b2', 'c3']);
  });
});

describe('GET /v2/sinclair/sssg-rules', () => {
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
  const params = { start_year: '2024', end_year: '2026' };

  it('asks for a range in a stable, unique order and reads the string total', async () => {
    const { http, calls } = fakeHttp({
      data: [
        {
          store_id: 'a1',
          store_name: 'X (Y)',
          opening_date: null,
          country: 'Indonesia',
          is_active: 'Yes',
          comp_2024: true,
          total_data: '2',
        },
      ],
      recordsTotal: '2',
    });
    const page = await fetchSssgPage(http, params, [2024, 2025], 0, signal);
    expect(calls[0]?.url).toBe(ENDPOINT);
    expect(calls[0]?.params).toEqual({
      ...params,
      order_by: 'store_id',
      order_by_type: 'ASC',
      skip: 0,
      limit: 10,
      is_no_limit: true,
    });
    expect(page.total).toBe(2);
    expect(page.rows[0]?.comp).toEqual({ 2024: true, 2025: false });
  });

  it('every range is a load-all window: limit 10 for the core check, is_no_limit, store_id order; no server sort', async () => {
    const { http, calls } = fakeHttp({ data: [], recordsTotal: 0 });
    const source = sssgSource(http, params, [2026]);
    await source.range(10_000, 10_000, signal, null);
    expect(calls[0]?.params).toMatchObject({
      order_by: 'store_id',
      order_by_type: 'ASC',
      skip: 10_000,
      limit: 10,
      is_no_limit: true,
    });
    expect([REQUEST_LIMIT, LOAD_WINDOW, source.window]).toEqual([10, 10_000, 10_000]);
    expect(source.maxLimit).toBeUndefined();
    expect(source.idOf?.(row())).toBe('a1');
    expect(source.canSortOnServer).toBeUndefined();
  });

  it('a query preview or a malformed response is an explicit error, never partial data', async () => {
    await expect(fetchSssgPage(fakeHttp('SELECT 1').http, params, [], 0, signal)).rejects.toThrow(
      QueryPreviewUnsupportedError,
    );
    await expect(fetchSssgPage(fakeHttp({ rows: [] }).http, params, [], 0, signal)).rejects.toThrow(
      UnexpectedResponseError,
    );
    expect(() => parseRow({ store_name: 'no id' }, [])).toThrow(UnexpectedResponseError);
    expect(parseRow({ store_id: 7, store_name: null, is_active: 'No' }, [2026])).toEqual({
      id: '7',
      store_id: '7',
      store_name: '',
      opening_date: null,
      country: '',
      is_active: 'No',
      comp: { 2026: false },
    });
  });
});
