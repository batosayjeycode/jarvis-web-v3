import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  type FootfallFilters,
} from '@/features/sinclair-footfall/model/filters';
import {
  ALL_STORE,
  buildBlocks,
  cellText,
  chartSpec,
  exportRows,
  grandTotals,
  headerGroups,
  periodLabel,
  sortValue,
  storeColumns,
  sumRows,
  tableColumns,
  toRows,
  type FootfallResponse,
} from '@/features/sinclair-footfall/model/report';

const TODAY = '2026-12-28';
const PIM = { id_store: 'm1', store_name: 'Sociolla PIM (PIM)', store_alias: 'PIM' };
const KOKAS = { id_store: 'm2', store_name: 'Sociolla Kokas (KOKAS)', store_alias: 'KOKAS' };
const NOALIAS = { id_store: 'ab12', store_name: 'Popup ()', store_alias: '' };

const filters = (change: Partial<FootfallFilters> = {}): FootfallFilters => ({ ...defaultFilters(TODAY), ...change });
const response = (change: Partial<FootfallResponse> = {}): FootfallResponse => ({
  data: [],
  data_compare: [],
  grand_total: {},
  grand_total_compare: {},
  ...change,
});

describe('filters (legacy resetFilter / onSearch / paramsFinal)', () => {
  it('defaults: the last 7 days, compared with the 7 days before; Daily; All Store', () => {
    expect(defaultFilters(TODAY)).toEqual({
      start: '2026-12-21',
      end: '2026-12-28',
      period: 'daily',
      compareStart: '2026-12-14',
      compareEnd: '2026-12-21',
      stores: [],
    });
  });

  it('URL: legacy keys; Daily writes no period; compare dates only with Compare; all_store follows the stores', () => {
    expect(filtersToQuery(filters({ start: '2026-11-01', end: '2026-11-02' }))).toEqual({
      start_date: '2026-11-01',
      end_date: '2026-11-02',
      action: 'all',
      all_store: '1',
    });
    expect(filtersToQuery(filters({ period: 'custom', stores: [PIM] }))).toEqual({
      start_date: '2026-12-21',
      end_date: '2026-12-28',
      period: 'custom',
      start_date_compare: '2026-12-14',
      end_date_compare: '2026-12-21',
      stores: JSON.stringify([{ store_name: 'Sociolla PIM (PIM)', id_store: 'm1', store_alias: 'PIM' }]),
      action: 'all',
      all_store: '0',
    });
  });

  it('URL round trip, including a legacy link', () => {
    const f = filters({ period: 'custom', stores: [PIM, KOKAS], compareStart: '2026-10-01', compareEnd: '2026-10-02' });
    expect(filtersFromQuery(filtersToQuery(f), defaultFilters(TODAY))).toEqual(f);
    const legacy = {
      start_date: '2026-11-01',
      end_date: '2026-11-02',
      period: 'hourly',
      stores: JSON.stringify([{ store_name: 'Sociolla PIM (PIM)', id_store: 'm1', store_alias: 'PIM' }]),
      all_store: '0',
      action: 'all',
      t: '1766800000000',
    };
    expect(filtersFromQuery(legacy, defaultFilters(TODAY))).toEqual(
      filters({ start: '2026-11-01', end: '2026-11-02', period: 'hourly', stores: [PIM] }),
    );
  });

  it('URL: a broken range, an unknown period or broken stores fall back to the defaults', () => {
    const d = defaultFilters(TODAY);
    expect(filtersFromQuery({ start_date: '2026-11-05', end_date: '2026-11-01' }, d)).toEqual(d);
    expect(filtersFromQuery({ start_date: '2026-13-01', end_date: '2026-13-02' }, d)).toEqual(d);
    expect(filtersFromQuery({ period: 'daily-ish' }, d)).toEqual(d);
    expect(filtersFromQuery({ stores: 'not json' }, d).stores).toEqual([]);
    expect(filtersFromQuery({ stores: '[{"store_name":"x"}]' }, d).stores).toEqual([]);
  });

  it('request: no period for Daily or Compare, store ids only, compare dates only with Compare', () => {
    expect(requestParams(filters())).toEqual({
      start_date: '2026-12-21',
      end_date: '2026-12-28',
      action: 'all',
      all_store: 1,
    });
    expect(requestParams(filters({ period: 'weekly', stores: [PIM, KOKAS] }))).toEqual({
      start_date: '2026-12-21',
      end_date: '2026-12-28',
      action: 'all',
      all_store: 0,
      period: 'weekly',
      stores: ['m1', 'm2'],
    });
    expect(requestParams(filters({ period: 'custom' }))).toEqual({
      start_date: '2026-12-21',
      end_date: '2026-12-28',
      action: 'all',
      all_store: 1,
      start_date_compare: '2026-12-14',
      end_date_compare: '2026-12-21',
    });
  });
});

describe('periodLabel (legacy row mapper)', () => {
  const range = { start: '2026-11-03', end: '2026-11-20' };
  it.each<[string, Parameters<typeof periodLabel>[1], string]>([
    ['2026-11-01 13', 'hourly', '01/Nov/2026 13:00:00'],
    ['2026-11-01 7', 'hourly', '01/Nov/2026 07:00:00'],
    ['2026-11 2', 'weekly', '08/Nov/2026 - 14/Nov/2026 [Week 2]'],
    ['2026-11 1', 'weekly', '03/Nov/2026 - 07/Nov/2026 [Week 1]'], // clipped to the searched start
    ['2026-11 3', 'weekly', '15/Nov/2026 - 20/Nov/2026 [Week 3]'], // clipped to the searched end
    ['2026-11', 'monthly', '2026/Nov'],
    ['2026', 'yearly', '2026'],
    ['2026-11-01', 'daily', '01/Nov/2026'],
    ['2026-11-01', 'custom', '01/Nov/2026'],
    ['odd', 'hourly', 'odd'],
  ])('%s (%s) → %s', (raw, period, label) => {
    expect(periodLabel(raw, period, range)).toBe(label);
  });

  it('week 5 ends on the last day of the month', () => {
    expect(periodLabel('2026-02 4', 'weekly', { start: '2026-02-01', end: '2026-03-31' })).toBe(
      '22/Feb/2026 - 28/Feb/2026 [Week 4]',
    );
    expect(periodLabel('2026-11 5', 'weekly', { start: '2026-11-01', end: '2026-12-31' })).toBe(
      '29/Nov/2026 - 30/Nov/2026 [Week 5]',
    );
  });
});

describe('store columns (legacy storeAliases + hasStoreActivity)', () => {
  it('no stores selected: one All Store column', () => {
    expect(storeColumns(filters(), response())).toEqual([ALL_STORE]);
  });

  it('selected stores keep their order; a store with no footfall in either range is left out', () => {
    const r = response({
      grand_total: { enter_pim: 0, exit_pim: 0, enter_kokas: 5, exit_kokas: 0 },
      grand_total_compare: { enter_pim: 0, exit_pim: 3 },
    });
    expect(storeColumns(filters({ stores: [PIM, KOKAS] }), r)).toEqual([
      { alias: 'pim', label: 'Sociolla PIM (PIM)' },
      { alias: 'kokas', label: 'Sociolla Kokas (KOKAS)' },
    ]);
    expect(storeColumns(filters({ stores: [PIM, KOKAS] }), response({ grand_total: { enter_kokas: 1 } }))).toEqual([
      { alias: 'kokas', label: 'Sociolla Kokas (KOKAS)' },
    ]);
  });

  it('a store without an alias uses its id, like the API column name (legacy dropped it as "other")', () => {
    expect(storeColumns(filters({ stores: [NOALIAS] }), response({ grand_total: { enter_ab12: 2 } }))).toEqual([
      { alias: 'ab12', label: 'Popup ()' },
    ]);
  });
});

describe('rows, totals and cells', () => {
  const columns = [
    { alias: 'pim', label: 'PIM' },
    { alias: 'kokas', label: 'KOKAS' },
  ];
  const raw = [
    { created_at: '2026-11-01', enter_pim: '1200', exit_pim: '1180', enter_kokas: '980', exit_kokas: null },
    { created_at: '2026-11-02', enter_pim: 1300, exit_pim: '1290', enter_kokas: 'x', exit_kokas: '7' },
  ];
  const rows = toRows(raw, columns, 'daily', { start: '2026-11-01', end: '2026-11-02' });

  it('counts become numbers (strings from SUM, null and junk → 0); the date is labelled', () => {
    expect(rows.map((r) => [r.date, r.values])).toEqual([
      ['01/Nov/2026', { enter_pim: 1200, exit_pim: 1180, enter_kokas: 980, exit_kokas: 0 }],
      ['02/Nov/2026', { enter_pim: 1300, exit_pim: 1290, enter_kokas: 0, exit_kokas: 7 }],
    ]);
  });

  it('All Store reads total_enter / total_exit, in rows and in the grand total', () => {
    const all = toRows([{ created_at: '2026', total_enter: '10', total_exit: '9' }], [ALL_STORE], 'yearly', {
      start: '2026-01-01',
      end: '2026-12-31',
    });
    expect(all[0]?.values).toEqual({ enter_all_store: 10, exit_all_store: 9 });
    expect(grandTotals({ total_enter: 10, total_exit: 9 }, [ALL_STORE])).toEqual({
      enter_all_store: 10,
      exit_all_store: 9,
    });
  });

  it('Subtotal sums the given rows; cells are legacy price text (grouped with ".")', () => {
    expect(sumRows(rows, columns)).toEqual({ enter_pim: 2500, exit_pim: 2470, enter_kokas: 980, exit_kokas: 7 });
    expect(cellText(must(rows[0]), 'enter_pim')).toBe('1.200');
    expect(cellText(must(rows[0]), 'exit_kokas')).toBe('0');
    expect(cellText(must(rows[0]), 'date')).toBe('01/Nov/2026');
  });

  it('Date sorts by the period as sent; counts by value', () => {
    expect(sortValue(must(rows[1]), 'date')).toBe('2026-11-02');
    expect(sortValue(must(rows[1]), 'exit_kokas')).toBe(7);
  });

  it('columns: Date, then Enter and Exit per store under a store header group', () => {
    expect(tableColumns(columns).map((c) => [c.key, c.label])).toEqual([
      ['date', 'Date'],
      ['enter_pim', 'Enter'],
      ['exit_pim', 'Exit'],
      ['enter_kokas', 'Enter'],
      ['exit_kokas', 'Exit'],
    ]);
    expect(headerGroups(columns)).toEqual([
      { label: '', span: 1 },
      { label: 'PIM', span: 2 },
      { label: 'KOKAS', span: 2 },
    ]);
  });
});

function must<T>(v: T | undefined): T {
  if (v === undefined) throw new Error('missing');
  return v;
}

describe('blocks, chart and CSV', () => {
  const columns = [{ alias: 'pim', label: 'PIM' }];
  const r = response({
    data: [
      { created_at: '2026-11-01', enter_pim: '5', exit_pim: '4' },
      { created_at: '2026-11-02', enter_pim: '6', exit_pim: '6' },
    ],
    data_compare: [{ created_at: '2026-10-01', enter_pim: '1', exit_pim: '1' }],
    grand_total: { enter_pim: 11, exit_pim: 10 },
    grand_total_compare: { enter_pim: 1, exit_pim: 1 },
  });
  const applied = filters({
    start: '2026-11-01',
    end: '2026-11-02',
    compareStart: '2026-10-01',
    compareEnd: '2026-10-02',
    stores: [PIM],
  });

  it('one block without Compare; with Compare a second block; headings and chart titles like legacy', () => {
    expect(buildBlocks(applied, r, columns).map((b) => b.key)).toEqual(['period']);
    const blocks = buildBlocks({ ...applied, period: 'custom' }, r, columns);
    expect(blocks.map((b) => [b.key, b.heading, b.chartTitle, b.total])).toEqual([
      [
        'period',
        'Period 01/Nov/2026 s/d 02/Nov/2026',
        'Period 01/Nov/2026 - 02/Nov/2026',
        { enter_pim: 11, exit_pim: 10 },
      ],
      [
        'compare',
        'Period Compare 01/Oct/2026 s/d 02/Oct/2026',
        'Period Compare 01/Oct/2026 - 02/Oct/2026',
        { enter_pim: 1, exit_pim: 1 },
      ],
    ]);
  });

  it('a block with no rows is left out (legacy shows a block only when it has rows)', () => {
    const blocks = buildBlocks({ ...applied, period: 'custom' }, { ...r, data_compare: [] }, columns);
    expect(blocks.map((b) => b.key)).toEqual(['period']);
  });

  it('chart: grouped bars, Enter and Exit per store, in period order', () => {
    const rows = toRows(r.data, columns, 'daily', applied);
    expect(chartSpec(rows, columns)).toEqual({
      kind: 'bar',
      categories: ['01/Nov/2026', '02/Nov/2026'],
      series: [
        { name: '(Enter) PIM', values: [5, 6] },
        { name: '(Exit) PIM', values: [4, 6] },
      ],
    });
  });

  it('chart: more than four stores are combined into one Enter and one Exit series', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((a) => ({ alias: a, label: a.toUpperCase() }));
    const raw = [
      Object.fromEntries([
        ['created_at', '2026-11-01'],
        ...five.flatMap((c) => [
          [`enter_${c.alias}`, '2'],
          [`exit_${c.alias}`, '1'],
        ]),
      ]),
    ];
    const spec = chartSpec(toRows(raw, five, 'daily', applied), five);
    expect(spec.series).toEqual([
      { name: '(Enter) All 5 stores', values: [10] },
      { name: '(Exit) All 5 stores', values: [5] },
    ]);
    const four = five.slice(0, 4);
    expect(chartSpec(toRows(raw, four, 'daily', applied), four).series).toHaveLength(8);
  });

  it('CSV: header, rows in table order, then Total; with Compare a first column names the block', () => {
    const [main] = buildBlocks(applied, r, columns);
    const block = must(main);
    expect(exportRows([{ block, rows: [...block.rows].reverse() }], columns)).toEqual([
      ['Date', 'PIM Enter', 'PIM Exit'],
      ['02/Nov/2026', 6, 6],
      ['01/Nov/2026', 5, 4],
      ['Total', 11, 10],
    ]);
    const both = buildBlocks({ ...applied, period: 'custom' }, r, columns);
    expect(
      exportRows(
        both.map((b) => ({ block: b, rows: b.rows })),
        columns,
      ),
    ).toEqual([
      ['Period', 'Date', 'PIM Enter', 'PIM Exit'],
      ['Period', '01/Nov/2026', 5, 4],
      ['Period', '02/Nov/2026', 6, 6],
      ['Period', 'Total', 11, 10],
      ['Period Compare', '01/Oct/2026', 1, 1],
      ['Period Compare', 'Total', 1, 1],
    ]);
  });
});
