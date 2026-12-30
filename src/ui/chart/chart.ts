// Chart rules for UiChart (ADR-005, ECharts): what a chart may show, the ECharts option for it, and the table
// that "View as table" shows. Pure functions; the component reads the theme from CSS tokens and loads ECharts.
//
// Rules (dataviz method): series take the palette slots in a fixed order and are never cycled (at most 8;
// fold the rest into "Other"); one value axis only; 2px lines and ≥8px markers; 4px rounded bar ends; a
// 2px surface gap between fills; a legend from two series up; text in text colours, never series colours.

import type { EChartsCoreOption } from 'echarts/core';

export type ChartKind = 'line' | 'bar' | 'pie';

export interface ChartSeries {
  name: string;
  /** One value per category; null = no value (a gap in a line). */
  values: readonly (number | null)[];
}

export interface ChartSpec {
  kind: ChartKind;
  /** Category labels: the x-axis of a line or bar chart, the slices of a pie. */
  categories: readonly string[];
  /** Line/bar: one or more series. Pie: exactly one. */
  series: readonly ChartSeries[];
  /** Bar charts: stack the series. */
  stacked?: boolean;
  /**
   * Bar charts: bars run sideways, categories down the left in the given order (first on top). For rankings
   * with long labels (page paths): the labels are cut with an ellipsis at a third of the width, never rotated.
   */
  horizontal?: boolean;
}

/** Colours and type from the theme tokens (`--jv-chart-*`, text and surface colours). */
export interface ChartTheme {
  series: readonly string[];
  text: string;
  muted: string;
  grid: string;
  axis: string;
  surface: string;
  fontFamily: string;
  fontSize: number;
}

export type ValueFormat = (value: number) => string;

export const MAX_SERIES = 8;

export const defaultFormat: ValueFormat = (v) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Why a spec cannot be drawn, or null. A chart never guesses around bad input. */
export function specProblem(spec: ChartSpec): string | null {
  if (spec.series.length === 0) return 'There is no series to show.';
  if (spec.kind === 'pie' && spec.series.length !== 1) return 'A pie chart shows exactly one series.';
  if (spec.series.length > MAX_SERIES) {
    return `A chart shows at most ${String(MAX_SERIES)} series; combine the rest into "Other".`;
  }
  const bad = spec.series.find((s) => s.values.length !== spec.categories.length);
  if (bad)
    return `Series "${bad.name}" has ${String(bad.values.length)} values for ${String(spec.categories.length)} categories.`;
  if (spec.kind === 'pie' && spec.series[0]?.values.some((v) => v !== null && v < 0)) {
    return 'A pie chart cannot show negative values.';
  }
  return null;
}

const KIND_NAME: Record<ChartKind, string> = { line: 'Line chart', bar: 'Bar chart', pie: 'Pie chart' };

/** The chart's text alternative: what it is, plus where the values are. */
export function chartSummary(spec: ChartSpec): string {
  const count = (n: number, one: string, many: string): string => `${String(n)} ${n === 1 ? one : many}`;
  const shape =
    spec.kind === 'pie'
      ? count(spec.categories.length, 'slice', 'slices')
      : `${count(spec.series.length, 'series', 'series')}, ${count(spec.categories.length, 'category', 'categories')}`;
  return `${KIND_NAME[spec.kind]}, ${shape}. Use "View as table" for the values.`;
}

export interface ChartTable {
  columns: { key: string; label: string; numeric: boolean }[];
  rows: { id: string; cells: Record<string, string> }[];
}

/** The same data as a table: one row per category; a pie adds each slice's share. */
export function chartTable(spec: ChartSpec, format: ValueFormat = defaultFormat): ChartTable {
  const cell = (v: number | null | undefined): string => (v === null || v === undefined ? '' : format(v));
  if (spec.kind === 'pie') {
    const values = spec.series[0]?.values ?? [];
    const sum = values.reduce<number>((a, v) => a + (v ?? 0), 0);
    return {
      columns: [
        { key: 'category', label: 'Category', numeric: false },
        { key: 'value', label: spec.series[0]?.name ?? 'Value', numeric: true },
        { key: 'share', label: 'Share', numeric: true },
      ],
      rows: spec.categories.map((category, i) => {
        const v = values[i] ?? null;
        const share = v === null || sum === 0 ? '' : `${((v / sum) * 100).toFixed(1)}%`;
        return { id: String(i), cells: { category, value: cell(v), share } };
      }),
    };
  }
  return {
    columns: [
      { key: 'category', label: 'Category', numeric: false },
      ...spec.series.map((s, j) => ({ key: `s${String(j)}`, label: s.name, numeric: true })),
    ],
    rows: spec.categories.map((category, i) => ({
      id: String(i),
      cells: Object.fromEntries([
        ['category', category],
        ...spec.series.map((s, j) => [`s${String(j)}`, cell(s.values[i])]),
      ]) as Record<string, string>,
    })),
  };
}

const LEGEND_ICON = 12;
const LEGEND_TEXT_GAP = 5;
const LEGEND_ITEM_GAP = 10;
const LEGEND_ROW = 24;

/**
 * Legend rows when the items wrap within `width` (px). Text width is estimated from the font size (no
 * canvas needed); a wide item takes a row of its own. Unknown width (0) counts as one row.
 */
/** Estimated width of the widest category label (same 0.6em-per-character estimate as the legend). */
export function edgeLabelWidth(categories: readonly string[], fontSize: number): number {
  return categories.reduce((widest, c) => Math.max(widest, c.length * fontSize * 0.6), 0);
}

export function legendRows(names: readonly string[], width: number, fontSize: number): number {
  if (names.length === 0) return 0;
  if (width <= 0) return 1;
  let rows = 1;
  let used = 0;
  for (const name of names) {
    const item = LEGEND_ICON + LEGEND_TEXT_GAP + name.length * fontSize * 0.6;
    const next = used === 0 ? item : used + LEGEND_ITEM_GAP + item;
    if (next > width && used > 0) {
      rows += 1;
      used = item;
    } else {
      used = next;
    }
  }
  return rows;
}

export interface OptionSettings {
  format?: ValueFormat;
  /** Texture on fills (forced colours / high contrast): identity without colour. */
  decal?: boolean;
  /** prefers-reduced-motion. */
  reducedMotion?: boolean;
  /** The chart's width in px, so the plot starts below a wrapping legend (0 = unknown). */
  width?: number;
}

/** The ECharts option for a valid spec (check `specProblem` first). */
export function buildOption(spec: ChartSpec, theme: ChartTheme, settings: OptionSettings = {}): EChartsCoreOption {
  const format = settings.format ?? defaultFormat;
  const formatValue = (v: unknown): string => (typeof v === 'number' ? format(v) : '');
  const text = { fontFamily: theme.fontFamily, fontSize: theme.fontSize };
  const legendShown = spec.kind === 'pie' ? spec.categories.length >= 2 : spec.series.length >= 2;
  const legendNames = spec.kind === 'pie' ? spec.categories : spec.series.map((s) => s.name);
  // Space above the plot: the legend's rows, never overlapped by bars, slices or the top axis label.
  const legendHeight = legendShown ? legendRows(legendNames, settings.width ?? 0, theme.fontSize) * LEGEND_ROW : 0;

  const common: EChartsCoreOption = {
    color: theme.series.slice(0, spec.kind === 'pie' ? spec.categories.length : spec.series.length),
    backgroundColor: 'transparent',
    animation: !settings.reducedMotion,
    textStyle: { ...text, color: theme.muted },
    // Only for the texture: the text alternative comes from UiChart (role="img" + summary + table).
    aria: { enabled: Boolean(settings.decal), label: { enabled: false }, decal: { show: Boolean(settings.decal) } },
    legend: {
      show: legendShown,
      top: 0,
      left: 0,
      icon: 'roundRect',
      itemWidth: LEGEND_ICON,
      itemHeight: LEGEND_ICON,
      itemGap: LEGEND_ITEM_GAP,
      textStyle: { ...text, color: theme.text },
    },
    tooltip: {
      trigger: spec.kind === 'line' ? 'axis' : 'item',
      axisPointer: { type: 'line', lineStyle: { color: theme.axis } },
      backgroundColor: theme.surface,
      borderColor: theme.grid,
      textStyle: { ...text, color: theme.text },
      valueFormatter: formatValue,
    },
  };

  if (spec.kind === 'pie') {
    const s = spec.series[0];
    return {
      ...common,
      series: [
        {
          type: 'pie',
          name: s?.name ?? '',
          radius: ['45%', '70%'],
          percentPrecision: 1, // same as the table's Share column
          // The pie lays out in the box below the legend.
          top: legendHeight,
          itemStyle: { borderColor: theme.surface, borderWidth: 2, borderRadius: 4 },
          label: { ...text, color: theme.text, formatter: '{b}: {d}%' },
          labelLine: { lineStyle: { color: theme.axis } },
          data: spec.categories.map((name, i) => ({ name, value: s?.values[i] ?? null })),
        },
      ],
    };
  }

  const stacked = spec.kind === 'bar' && Boolean(spec.stacked);
  const horizontal = spec.kind === 'bar' && Boolean(spec.horizontal);
  // Lines run edge to edge, so a label centred on the last points hangs past the plot by up to half its width
  // (ECharts may skip labels, so it is not always the last category): keep that much room on the right.
  const rightRoom =
    spec.kind === 'bar' ? 16 : Math.max(16, Math.ceil((edgeLabelWidth(spec.categories, theme.fontSize) + 4) / 2));
  const categoryAxis = {
    type: 'category',
    data: [...spec.categories],
    boundaryGap: spec.kind === 'bar',
    axisLine: { lineStyle: { color: theme.axis } },
    axisTick: { show: false },
    axisLabel: {
      ...text,
      color: theme.muted,
      hideOverlap: true,
    },
  };
  const valueAxis = {
    type: 'value',
    axisLabel: { ...text, color: theme.muted, formatter: formatValue, hideOverlap: true },
    splitLine: { lineStyle: { color: theme.grid } },
  };
  return {
    ...common,
    // Axis labels stay inside the plot box (first/last category labels and long store names included).
    grid: {
      left: 8,
      right: rightRoom,
      top: legendHeight + 16,
      bottom: 8,
      outerBoundsMode: 'same',
      outerBoundsContain: 'axisLabel',
    },
    ...(horizontal
      ? {
          // Category labels at most a third of the chart (the full text is in the tooltip and the table).
          yAxis: {
            ...categoryAxis,
            inverse: true,
            axisLabel: {
              ...categoryAxis.axisLabel,
              hideOverlap: false,
              width: Math.max(80, Math.round((settings.width ?? 360) / 3)),
              overflow: 'truncate',
            },
          },
          xAxis: valueAxis,
        }
      : { xAxis: categoryAxis, yAxis: valueAxis }),
    series: spec.series.map((s) =>
      spec.kind === 'line'
        ? {
            type: 'line',
            name: s.name,
            data: [...s.values],
            lineStyle: { width: 2 },
            symbol: 'circle',
            symbolSize: 8,
            showSymbol: spec.categories.length <= 31,
            connectNulls: false,
            emphasis: { focus: 'series' },
          }
        : {
            type: 'bar',
            name: s.name,
            data: [...s.values],
            barMaxWidth: 32,
            ...(stacked ? { stack: 'total' } : {}),
            // 2px surface gap between neighbouring fills; rounded data ends (not inside a stack).
            itemStyle: {
              borderColor: theme.surface,
              borderWidth: 1,
              borderRadius: stacked ? 0 : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0],
            },
            emphasis: { focus: 'series' },
          },
    ),
  };
}
