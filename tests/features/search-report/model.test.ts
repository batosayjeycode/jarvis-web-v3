import { describe, expect, it } from 'vitest';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  topNProblem,
} from '@/features/search-report/model/filters';
import { parsePeriod, periodsOf, timelineChart } from '@/features/search-report/model/report';

describe('search report filters', () => {
  const defaults = defaultFilters('2026-12-28');

  it('defaults: 1st of the month to today, top 10, daily, everything else empty', () => {
    expect(defaults).toEqual({
      start: '2026-12-01',
      end: '2026-12-28',
      keywords: [],
      platforms: [],
      topN: '10',
      per: 'daily',
    });
  });

  it('reads legacy URLs: repeated keys, a single keyword, bad values fall back', () => {
    expect(
      filtersFromQuery({ keywords: 'serum', platform: ['soco', 'soco'], top_n: 'x', per: 'weekly' }, defaults),
    ).toEqual({
      ...defaults,
      keywords: ['serum'],
      platforms: ['soco'],
    });
    expect(filtersFromQuery({ start_date: '2026-12-10', end_date: '2026-12-01' }, defaults).start).toBe('2026-12-01');
  });

  it('round-trips through the URL and builds the request', () => {
    const f = { ...defaults, keywords: ['a b'], platforms: ['soco'], topN: ' 25 ', per: 'yearly' as const };
    expect(filtersFromQuery(filtersToQuery(f), defaults)).toEqual({ ...f, topN: '25' });
    expect(requestParams(f)).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-28',
      top_n: 25,
      per: 'yearly',
      keywords: ['a b'],
      platform: ['soco'],
    });
  });

  it('Top is a whole number from 1 to 1,000', () => {
    for (const ok of ['1', '10', '1000', ' 7 ']) expect(topNProblem(ok)).toBeNull();
    for (const bad of ['', '0', '-1', '1.5', '1001', 'ten']) expect(topNProblem(bad)).not.toBeNull();
  });
});

describe('search report periods and chart', () => {
  it('parses dim_calendar texts into legacy labels', () => {
    expect(parsePeriod('02-Dec-2026', 'daily')).toEqual({ key: '2026-12-02', label: '02/Dec/2026' });
    expect(parsePeriod('2-dec-2026', 'daily')).toEqual({ key: '2026-12-02', label: '02/Dec/2026' });
    expect(parsePeriod('Nov-2026', 'monthly')).toEqual({ key: '2026-11', label: '2026/Nov' });
    expect(parsePeriod('2026', 'yearly')).toEqual({ key: '2026', label: '2026' });
    expect(parsePeriod('2026-12-02', 'daily')).toBeNull();
  });

  it('lists every period of the range', () => {
    expect(periodsOf('2026-12-30', '2027-01-02', 'daily').map((p) => p.key)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(periodsOf('2026-11-15', '2027-02-01', 'monthly').map((p) => p.label)).toEqual([
      '2026/Nov',
      '2026/Dec',
      '2027/Jan',
      '2027/Feb',
    ]);
    expect(periodsOf('2025-06-01', '2026-01-01', 'yearly').map((p) => p.key)).toEqual(['2025', '2026']);
  });

  it('unknown period texts keep the API periods in its order', () => {
    const chart = timelineChart(
      [
        { per: 'W1', keyword: 'a', total_search: 2 },
        { per: 'W2', keyword: 'a', total_search: 3 },
      ],
      { start: '2026-12-01', end: '2026-12-28', per: 'daily' },
    );
    expect(chart?.spec.categories).toEqual(['W1', 'W2']);
    expect(chart?.spec.series).toEqual([{ name: 'a', values: [2, 3] }]);
  });

  it('no timeline: no chart', () => {
    expect(timelineChart([], { start: '2026-12-01', end: '2026-12-02', per: 'daily' })).toBeNull();
  });
});
