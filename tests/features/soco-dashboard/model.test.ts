import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  startCase,
} from '@/features/soco-dashboard/model/filters';
import { monthlyChart, monthsOf, reviewItems, topCellText } from '@/features/soco-dashboard/model/report';
import { fetchAcquisitionSources, fetchCities } from '@/features/resources';
import type { HttpClient } from '@/platform/http';

const D = defaultFilters('2026-12-28');

describe('filters', () => {
  it('defaults to the 1st of the month to today, city area, everything else empty', () => {
    expect(D).toEqual({ start: '2026-12-01', end: '2026-12-28', funnels: [], area: 'city', cities: [], provinces: [] });
  });

  it('round-trips through the legacy URL; only the chosen area travels', () => {
    const f = {
      ...D,
      funnels: ['organic'],
      area: 'province' as const,
      provinces: [{ id: 'p1', name: 'DKI Jakarta' }],
      cities: [{ id: 'c1', name: 'Jakarta' }],
    };
    const q = filtersToQuery(f);
    expect(q).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      area: 'province',
      registration_funnel: ['organic'],
      province: JSON.stringify([{ id: 'p1', province: 'DKI Jakarta' }]),
    });
    expect(filtersFromQuery(q, D)).toEqual({ ...f, cities: [] });
    expect(requestParams(f)).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      area: 'province',
      province: ['p1'],
      registration_funnel: ['organic'],
    });
  });

  it('ignores a broken URL: reversed period, bad JSON, unknown area', () => {
    expect(filtersFromQuery({ start_date: '2026-12-10', end_date: '2026-12-01', area: 'x', city: '{oops' }, D)).toEqual(
      D,
    );
    expect(filtersFromQuery({ city: '[{"id":7,"city":"Bandung"},{"city":"no id"}]' }, D).cities).toEqual([
      { id: '7', name: 'Bandung' },
    ]);
  });

  it('labels acquisition sources like legacy startCase', () => {
    expect(startCase('google_ads')).toBe('Google Ads');
    expect(startCase('tiktokShop')).toBe('Tiktok Shop');
  });
});

describe('report', () => {
  it('lists the months of a period across a year boundary', () => {
    expect(monthsOf('2026-11-20', '2027-02-01').map((m) => m.key)).toEqual([
      'NOVEMBER 2026',
      'DECEMBER 2026',
      'JANUARY 2027',
      'FEBRUARY 2027',
    ]);
    expect(monthsOf('2026-05-01', '2026-05-31').map((m) => m.label)).toEqual(['May 2026']);
  });

  it('matches the backend month keys whatever their case or padding', () => {
    const spec = monthlyChart(
      { start: '2026-12-01', end: '2026-12-28' },
      [{ date: ' december 2026 ', a: '12.345' }],
      [{ name: 'A', key: 'a' }],
    );
    expect(spec.series).toEqual([{ name: 'A', values: [12.35] }]);
  });

  it('formats totals and Top cells like legacy', () => {
    expect(
      reviewItems({
        total_review: null,
        total_trusted_review: '1000',
        total_product_reviewed: 2,
        total_unique_user_reviewing: 'x',
        average_review_per_sku: null,
        period_review: [],
      }).map((i) => i.value),
    ).toEqual(['0 Reviews', '1.000 Reviews', '2 Products', '0 User(s)', '0 Reviews']);
    const row = { id: '1', rank: 1, name: 'A', total_review: 12345, average_rating: 4.5 };
    expect(['rank', 'name', 'total_review', 'average_rating'].map((k) => topCellText(row, k))).toEqual([
      '1',
      'A',
      '12.345',
      '4,50',
    ]);
  });
});

describe('shared option lists', () => {
  const http = (data: unknown): HttpClient =>
    ({ get: () => Promise.resolve({ data: { data } }) }) as unknown as HttpClient;

  it('cities keep id and name; acquisition sources are distinct', async () => {
    expect(await fetchCities(http([{ id: 3, city: 'Jakarta' }, { city: 'no id' }]))).toEqual([
      { id: '3', name: 'Jakarta' },
    ]);
    expect(
      await fetchAcquisitionSources(
        http([{ acquisition_source: 'a' }, { acquisition_source: 'a' }, {}, { acquisition_source: 'b' }]),
      ),
    ).toEqual(['a', 'b']);
  });
});
