// Charts (ADR-005: ECharts + vue-echarts). Import UiChart from here; ECharts itself loads lazily.
export { default as UiChart } from './UiChart.vue';
export { MAX_SERIES, chartTable, defaultFormat, specProblem } from './chart';
export type { ChartKind, ChartSeries, ChartSpec, ValueFormat } from './chart';
