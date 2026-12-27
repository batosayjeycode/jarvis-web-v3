// UiChart states (P3-CHART-01). Sample numbers only, for layout and colour checks.
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { UiChart, type ChartSpec } from '..';

const days = Array.from({ length: 14 }, (_, i) => `${String(i + 1)} Nov`);
const wave = (base: number, swing: number, phase: number): number[] =>
  days.map((_, i) => Math.round(base + swing * Math.sin(i / 2 + phase)));

const LINE: ChartSpec = {
  kind: 'line',
  categories: days,
  series: [
    { name: 'Visitors', values: wave(1800, 400, 0) },
    { name: 'Registered', values: wave(1100, 250, 1) },
    { name: 'Buyers', values: wave(600, 150, 2) },
  ],
};

const STORES = ['Pondok Indah', 'Kota Kasablanka', 'Paris Van Java', 'Tunjungan', 'Bali Galeria'];
const BAR: ChartSpec = {
  kind: 'bar',
  categories: STORES,
  series: [
    { name: 'Offline', values: [1204, 980, 640, 720, 410] },
    { name: 'Online', values: [860, 790, 520, 455, 300] },
  ],
};

const PIE: ChartSpec = {
  kind: 'pie',
  categories: ['Very satisfied', 'Satisfied', 'Neutral', 'Unsatisfied'],
  series: [{ name: 'Answers', values: [412, 288, 96, 31] }],
};

const meta = {
  title: 'Charts/UiChart',
  component: UiChart,
  args: { spec: LINE, title: 'Daily visitors' },
  // Charts sit on a card surface in pages; the gaps between fills are drawn in that surface colour.
  decorators: [
    () => ({
      template:
        '<div style="background: var(--jv-color-bg-surface); padding: var(--jv-space-4); max-width: 860px"><story /></div>',
    }),
  ],
} satisfies Meta<typeof UiChart>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Line: Story = {};

export const SingleSeries: Story = {
  args: { spec: { ...LINE, series: LINE.series.slice(0, 1) }, title: 'Visitors (one series: no legend)' },
};

export const WithGap: Story = {
  args: {
    spec: {
      ...LINE,
      series: [{ name: 'Visitors', values: LINE.series[0]?.values.map((v, i) => (i === 6 ? null : v)) ?? [] }],
    },
    title: 'A missing day stays a gap',
  },
};

export const Bar: Story = { args: { spec: BAR, title: 'Orders per store' } };

export const StackedBar: Story = { args: { spec: { ...BAR, stacked: true }, title: 'Orders per store, stacked' } };

export const Pie: Story = { args: { spec: PIE, title: 'Satisfaction', height: '280px' } };

export const EightSeries: Story = {
  args: {
    spec: {
      kind: 'line',
      categories: days,
      series: Array.from({ length: 8 }, (_, i) => ({
        name: `Series ${String(i + 1)}`,
        values: wave(300 + i * 150, 80, i),
      })),
    },
    title: 'All eight palette slots, in order',
  },
};

export const Percent: Story = {
  args: {
    spec: { kind: 'bar', categories: STORES, series: [{ name: 'Conversion', values: [12.5, 9.75, 14, 8.2, 11] }] },
    title: 'Conversion rate (custom format)',
    format: (v: number) => `${v.toFixed(1)}%`,
  },
};

export const Loading: Story = { args: { loading: true } };

export const Empty: Story = {
  args: { spec: { kind: 'bar', categories: [], series: [{ name: 'Orders', values: [] }] } },
};

export const Invalid: Story = {
  args: { spec: { ...PIE, series: [...PIE.series, ...PIE.series] }, title: 'Invalid spec' },
};
