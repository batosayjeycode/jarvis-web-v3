// Sales Operation Dashboard chart models: periods, period charts, Order Value Distribution, NRGA, OVD matrix rules.
import { periodChart, periodList, PERIOD_CHARTS, splitsWithData } from '@/features/b2c-sales/model/period';
import { ovdChart, ovdPeriodLabel } from '@/features/b2c-sales/model/ovd';
import { nrgaChart } from '@/features/b2c-sales/model/nrga';
import { rangeIssues, validateDraft } from '@/features/b2c-sales/model/ovd-matrix';
import type { PeriodResponse } from '@/features/b2c-sales/api/sales-operation';

const NMV = PERIOD_CHARTS.find((c) => c.metric === 'nmv');
if (!NMV) throw new Error('NMV chart missing');

describe('periodList', () => {
  it('pairs each MP period with the CP period at the same position', () => {
    const list = periodList(
      { start: '2026-11-15', end: '2026-12-31' },
      { start: '2026-09-01', end: '2026-10-31' },
      'monthly',
    );
    expect(list).toEqual([
      { key: '202611', label: 'Nov 2026', compareKey: '202609', compareLabel: 'Sep 2026' },
      { key: '202612', label: 'Dec 2026', compareKey: '202610', compareLabel: 'Oct 2026' },
    ]);
  });

  it('builds daily and yearly keys, and caps monthly lists at 25 like jarvis-api', () => {
    const daily = periodList(
      { start: '2026-12-30', end: '2027-01-01' },
      { start: '2026-11-30', end: '2026-12-01' },
      'daily',
    );
    expect(daily.map((p) => p.key)).toEqual(['20261230', '20261231', '20270101']);
    expect(daily[0]?.label).toBe('30/Dec/2026');
    expect(daily[2]?.compareKey).toBe(''); // CP is shorter: no comparison
    expect(
      periodList({ start: '2024-01-01', end: '2026-12-31' }, { start: '2023-01-01', end: '2023-12-31' }, 'yearly')[0],
    ).toEqual({ key: '2024', label: '2024', compareKey: '2023', compareLabel: '2023' });
    expect(
      periodList({ start: '2020-01-01', end: '2026-12-31' }, { start: '2020-01-01', end: '2026-12-31' }, 'monthly'),
    ).toHaveLength(25);
  });
});

describe('periodChart', () => {
  const data: PeriodResponse = {
    mp: [{ nmv_mp_202612: '300', nmv_cp_202611: '250', nmv_growth_202612: '20.00' }],
    platform: [
      { order_source: 'shopee', nmv_mp_202612: '100', nmv_cp_202611: '80', nmv_growth_202612: '25.00' },
      { order_source: 'sociolla', nmv_mp_202612: '200' },
    ],
    store: [],
    meta: null,
  };
  const periods = periodList(
    { start: '2026-12-01', end: '2026-12-31' },
    { start: '2026-11-01', end: '2026-11-30' },
    'monthly',
  );
  const base = { data, info: NMV, periods, mainText: 'MP dates', compareText: 'CP dates' };

  it('shows MP and CP values per entity and period', () => {
    expect(periodChart({ ...base, split: 'platform', view: 'value' })).toEqual({
      kind: 'bar',
      categories: ['shopee (Dec 2026)', 'sociolla (Dec 2026)'],
      series: [
        { name: 'NMV (MP) MP dates', values: [100, 200] },
        { name: 'NMV (CP) CP dates', values: [80, 0] },
      ],
    });
  });

  it('shows the growth jarvis-api works out, on its own axis', () => {
    expect(periodChart({ ...base, split: 'main_period', view: 'growth' })).toEqual({
      kind: 'bar',
      categories: ['Dec 2026'],
      series: [{ name: 'NMV Growth (%)', values: [20] }],
    });
  });

  it('has nothing to plot for a split without rows', () => {
    expect(periodChart({ ...base, split: 'store', view: 'value' })).toBeNull();
    expect(splitsWithData(data)).toEqual(['main_period', 'platform']);
  });
});

describe('ovdChart', () => {
  it('stacks the orders of each range per period, in the order jarvis-api lists the ranges', () => {
    const spec = ovdChart(
      {
        mp: [
          { entity: '2026-11', range: 'Low', orders: 5 },
          { entity: '2026-12', range: 'Low', orders: 7 },
          { entity: '2026-12', range: 'High', orders: 2 },
        ],
        platform: [],
        store: [],
      },
      'main_period',
      'monthly',
    );
    expect(spec).toEqual({
      kind: 'bar',
      stacked: true,
      categories: ['Nov 2026', 'Dec 2026'],
      series: [
        { name: 'Low', values: [5, 7] },
        { name: 'High', values: [0, 2] },
      ],
    });
    expect(ovdPeriodLabel('2026-12-05', 'daily')).toBe('05/Dec/2026');
    expect(ovdPeriodLabel('2026', 'yearly')).toBe('2026');
  });

  it('folds ranges after the seventh into Other', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ entity: 'shopee', range: `R${String(i)}`, orders: 1 }));
    const spec = ovdChart({ mp: [], platform: rows, store: [] }, 'platform', 'monthly');
    expect(spec?.series.map((s) => s.name)).toEqual(['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'Other']);
    expect(spec?.series.at(-1)?.values).toEqual([3]);
  });
});

describe('nrgaChart', () => {
  const rows = [
    {
      id: '1',
      cells: {
        order_source: 'shopee',
        net_revenue_mp: 120,
        net_revenue_cp: 100,
        net_revenue_target: 150,
        net_revenue_growth: 20,
        net_revenue_ach: 80,
      },
    },
    { id: '2', cells: { offlinestore_store_alias: 'S01', net_revenue_mp: 50 } },
  ];
  it('shows amounts or percentages, one group per row', () => {
    expect(nrgaChart(rows, 'amount', 'MP', 'CP')?.series.map((s) => [s.name, s.values])).toEqual([
      ['Net Revenue (MP) MP', [120, 50]],
      ['Net Revenue (CP) CP', [100, 0]],
      ['Net Revenue Target', [150, 0]],
    ]);
    expect(nrgaChart(rows, 'percent', 'MP', 'CP')?.categories).toEqual(['shopee', 'S01']);
    expect(nrgaChart([], 'amount', 'MP', 'CP')).toBeNull();
  });
});

describe('OVD matrix rules', () => {
  it('requires every field as whole numbers with From ≤ To', () => {
    expect(validateDraft({ label: ' ', from: '1', to: '2' })).toEqual({
      error: 'Enter the label, From Value and To Value.',
    });
    expect(validateDraft({ label: 'A', from: '1.5', to: '2' })).toEqual({
      error: 'From Value and To Value must be whole numbers.',
    });
    expect(validateDraft({ label: 'A', from: '5', to: '2' })).toEqual({
      error: 'From Value must be less than or equal to To Value.',
    });
    expect(validateDraft({ label: ' A ', from: '0', to: '0' })).toEqual({ value: { label: 'A', from: 0, to: 0 } });
  });

  it('points out overlapping ranges and gaps', () => {
    const issues = rangeIssues(
      [
        { id: '3', label: 'C', from: 600, to: 900 },
        { id: '1', label: 'A', from: 0, to: 100 },
        { id: '2', label: 'B', from: 90, to: 200 },
      ],
      String,
    );
    expect(issues.map((i) => i.kind)).toEqual(['overlap', 'gap']);
    expect(issues[0]?.text).toContain('90 to 100');
    expect(issues[1]?.text).toContain('201 to 599');
    expect(
      rangeIssues(
        [
          { id: '1', label: 'A', from: 0, to: 100 },
          { id: '2', label: 'B', from: 101, to: 200 },
        ],
        String,
      ),
    ).toEqual([]);
  });
});
