import {
  buildOption,
  chartSummary,
  chartTable,
  defaultFormat,
  legendRows,
  MAX_SERIES,
  specProblem,
  type ChartSpec,
  type ChartTheme,
} from '@/ui/chart/chart';

const theme: ChartTheme = {
  series: ['#s1', '#s2', '#s3', '#s4', '#s5', '#s6', '#s7', '#s8'],
  text: '#text',
  muted: '#muted',
  grid: '#grid',
  axis: '#axis',
  surface: '#surface',
  fontFamily: 'system-ui',
  fontSize: 12,
};

const line: ChartSpec = {
  kind: 'line',
  categories: ['1 Nov', '2 Nov', '3 Nov'],
  series: [
    { name: 'Visitors', values: [10, null, 30] },
    { name: 'Buyers', values: [1, 2, 3] },
  ],
};
const pie: ChartSpec = { kind: 'pie', categories: ['Yes', 'No'], series: [{ name: 'Answers', values: [3, 1] }] };

// Reads a dotted path out of the (untyped) ECharts option, for assertions only.
const at = (value: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], value);
const opt = (spec: ChartSpec, settings = {}): unknown => buildOption(spec, theme, settings);
const fn = (value: unknown, path: string) => at(value, path) as (v: unknown) => string;

describe('specProblem: a chart never guesses around bad input', () => {
  it('accepts a valid spec', () => {
    expect(specProblem(line)).toBeNull();
    expect(specProblem(pie)).toBeNull();
  });

  it.each<[string, ChartSpec, RegExp]>([
    ['no series', { ...line, series: [] }, /no series/],
    ['pie with two series', { ...pie, series: [...pie.series, ...pie.series] }, /exactly one series/],
    [
      'more than eight series',
      { ...line, series: Array.from({ length: 9 }, (_, i) => ({ name: `S${String(i)}`, values: [1, 2, 3] })) },
      /at most 8 series; combine the rest into "Other"/,
    ],
    ['value count mismatch', { ...line, series: [{ name: 'Short', values: [1, 2] }] }, /"Short" has 2 values for 3/],
    ['negative pie slice', { ...pie, series: [{ name: 'A', values: [3, -1] }] }, /negative/],
  ])('%s', (_, spec, message) => {
    expect(specProblem(spec)).toMatch(message);
  });

  it('allows exactly MAX_SERIES series', () => {
    const series = Array.from({ length: MAX_SERIES }, (_, i) => ({ name: `S${String(i)}`, values: [1, 2, 3] }));
    expect(specProblem({ ...line, series })).toBeNull();
  });
});

describe('chartSummary (text alternative)', () => {
  it('names the kind and shape, and points to the table', () => {
    expect(chartSummary(line)).toBe('Line chart, 2 series, 3 categories. Use "View as table" for the values.');
    expect(chartSummary({ ...line, kind: 'bar', series: line.series.slice(1) })).toBe(
      'Bar chart, 1 series, 3 categories. Use "View as table" for the values.',
    );
    expect(chartSummary({ ...pie, categories: ['Only'], series: [{ name: 'A', values: [1] }] })).toBe(
      'Pie chart, 1 slice. Use "View as table" for the values.',
    );
  });
});

describe('chartTable ("View as table")', () => {
  it('line/bar: one row per category, one column per series; a gap stays empty', () => {
    const t = chartTable(line);
    expect(t.columns.map((c) => c.label)).toEqual(['Category', 'Visitors', 'Buyers']);
    expect(t.rows.map((r) => Object.values(r.cells))).toEqual([
      ['1 Nov', '10', '1'],
      ['2 Nov', '', '2'],
      ['3 Nov', '30', '3'],
    ]);
  });

  it('pie: value and share of the total', () => {
    expect(chartTable(pie).rows.map((r) => r.cells)).toEqual([
      { category: 'Yes', value: '3', share: '75.0%' },
      { category: 'No', value: '1', share: '25.0%' },
    ]);
  });

  it('uses the given number format, the same one the chart uses', () => {
    const t = chartTable(line, (v) => `Rp ${String(v)}`);
    expect(t.rows[0]?.cells.s0).toBe('Rp 10');
  });

  it('default format: thousands separators, at most two decimals', () => {
    expect(defaultFormat(1234567.891)).toBe('1,234,567.89');
    expect(defaultFormat(0)).toBe('0');
  });
});

describe('legend layout: the plot starts below a wrapping legend', () => {
  const names = [
    '(Enter) Sociolla Pondok Indah (PIM)',
    '(Exit) Sociolla Pondok Indah (PIM)',
    '(Enter) Kokas',
    '(Exit) Kokas',
  ];

  it('legendRows wraps items greedily within the width; unknown width is one row', () => {
    expect(legendRows([], 800, 12)).toBe(0);
    expect(legendRows(names, 0, 12)).toBe(1);
    expect(legendRows(names, 2000, 12)).toBe(1);
    expect(legendRows(names, 600, 12)).toBe(2);
    expect(legendRows(names, 260, 12)).toBe(3); // the two short names share the last row
    // An item wider than the chart still takes one row, never zero.
    expect(legendRows(['x'.repeat(200)], 100, 12)).toBe(1);
  });

  it('the grid top and the pie box grow with the legend rows', () => {
    const four: ChartSpec = { kind: 'bar', categories: ['a'], series: names.map((name) => ({ name, values: [1] })) };
    expect(at(opt(four, { width: 2000 }), 'grid.top')).toBe(40);
    expect(at(opt(four, { width: 260 }), 'grid.top')).toBe(3 * 24 + 16);
    expect(at(opt({ ...four, series: four.series.slice(0, 1) }, { width: 260 }), 'grid.top')).toBe(16);
    const slices: ChartSpec = { kind: 'pie', categories: names, series: [{ name: 'A', values: [1, 2, 3, 4] }] };
    expect(at(opt(slices, { width: 260 }), 'series.0.top')).toBe(3 * 24);
  });
});

describe('buildOption (ECharts)', () => {
  it('series take the palette slots in order and nothing is cycled', () => {
    expect(at(opt(line), 'color')).toEqual(['#s1', '#s2']);
    expect(at(opt(pie), 'color')).toEqual(['#s1', '#s2']);
  });

  it('a legend only from two series up (pie: two slices)', () => {
    expect(at(opt(line), 'legend.show')).toBe(true);
    expect(at(opt({ ...line, series: line.series.slice(0, 1) }), 'legend.show')).toBe(false);
    expect(at(opt({ ...pie, categories: ['One'], series: [{ name: 'A', values: [1] }] }), 'legend.show')).toBe(false);
  });

  it('one value axis; text in text colours, never series colours', () => {
    const o = opt(line);
    expect(Array.isArray(at(o, 'yAxis'))).toBe(false);
    expect(at(o, 'yAxis.type')).toBe('value');
    expect(at(o, 'legend.textStyle.color')).toBe('#text');
    expect(at(o, 'xAxis.axisLabel.color')).toBe('#muted');
    expect(at(o, 'yAxis.splitLine.lineStyle.color')).toBe('#grid');
    expect(at(o, 'xAxis.axisLine.lineStyle.color')).toBe('#axis');
    expect(at(o, 'grid.outerBoundsMode')).toBe('same');
    expect(at(o, 'grid.outerBoundsContain')).toBe('axisLabel');
  });

  it('line charts keep half the widest category label free on the right, so an edge label is never cut', () => {
    const long = { ...line, categories: line.categories.map((_, i) => `${String(i + 10)}/Dec/2026`) };
    const right = at(opt(long), 'grid.right') as number;
    expect(right).toBeGreaterThan(16);
    expect(right).toBeGreaterThanOrEqual((11 * 12 * 0.6) / 2);
    expect(at(opt({ ...long, kind: 'bar' }), 'grid.right')).toBe(16);
  });

  it('line marks: 2px lines, 8px markers, gaps stay gaps; axis tooltip', () => {
    const o = opt(line);
    expect(at(o, 'series.0.lineStyle.width')).toBe(2);
    expect(at(o, 'series.0.symbolSize')).toBe(8);
    expect(at(o, 'series.0.connectNulls')).toBe(false);
    expect(at(o, 'series.0.data')).toEqual([10, null, 30]);
    expect(at(o, 'tooltip.trigger')).toBe('axis');
  });

  it('bars: rounded data ends and a surface gap; stacked bars stack with square segments', () => {
    const bar = opt({ ...line, kind: 'bar' });
    expect(at(bar, 'series.0.itemStyle.borderRadius')).toEqual([4, 4, 0, 0]);
    expect(at(bar, 'series.0.itemStyle.borderColor')).toBe('#surface');
    expect(at(bar, 'series.0.stack')).toBeUndefined();
    expect(at(bar, 'tooltip.trigger')).toBe('item');
    const stacked = opt({ ...line, kind: 'bar', stacked: true });
    expect(at(stacked, 'series.1.stack')).toBe('total');
    expect(at(stacked, 'series.1.itemStyle.borderRadius')).toBe(0);
  });

  it('horizontal bars: categories down the left in order (first on top), cut at a third of the width', () => {
    const ranked: ChartSpec = {
      kind: 'bar',
      horizontal: true,
      categories: ['all-sociolla/sales[Section:summary]', 'home'],
      series: [{ name: 'Visits', values: [9, 3] }],
    };
    const o = opt(ranked, { width: 600 });
    expect(at(o, 'yAxis.type')).toBe('category');
    expect(at(o, 'yAxis.inverse')).toBe(true);
    expect(at(o, 'yAxis.data')).toEqual(ranked.categories);
    expect(at(o, 'yAxis.axisLabel.width')).toBe(200);
    expect(at(o, 'yAxis.axisLabel.overflow')).toBe('truncate');
    expect(at(o, 'xAxis.type')).toBe('value');
    expect(at(o, 'series.0.itemStyle.borderRadius')).toEqual([0, 4, 4, 0]);
    expect(at(opt({ ...ranked, stacked: true }), 'series.0.itemStyle.borderRadius')).toBe(0);
    // Unknown width: a readable minimum.
    expect(at(opt(ranked), 'yAxis.axisLabel.width')).toBe(120);
  });

  it('pie: a ring with surface gaps between slices', () => {
    const o = opt(pie);
    expect(at(o, 'series.0.type')).toBe('pie');
    expect(at(o, 'series.0.data')).toEqual([
      { name: 'Yes', value: 3 },
      { name: 'No', value: 1 },
    ]);
    expect(at(o, 'series.0.itemStyle.borderColor')).toBe('#surface');
    expect(at(o, 'series.0.percentPrecision')).toBe(1);
  });

  it('values are formatted with the given format in axis labels and tooltips', () => {
    const o = opt(line, { format: (v: number) => `${String(v)}%` });
    expect(fn(o, 'yAxis.axisLabel.formatter')(5)).toBe('5%');
    expect(fn(o, 'tooltip.valueFormatter')(7)).toBe('7%');
    expect(fn(o, 'tooltip.valueFormatter')(null)).toBe('');
  });

  it('texture only when asked (forced colours / high contrast); motion off when reduced', () => {
    expect(at(opt(line), 'aria.decal.show')).toBe(false);
    expect(at(opt(line, { decal: true }), 'aria.decal.show')).toBe(true);
    expect(at(opt(line), 'animation')).toBe(true);
    expect(at(opt(line, { reducedMotion: true }), 'animation')).toBe(false);
  });
});
