<script setup lang="ts">
// Chart (roadmap P3-CHART-01, ADR-005: ECharts + vue-echarts). ECharts loads in its own chunk the first
// time a chart is shown. Colours come from the theme tokens (`--jv-chart-*`), so series keep the same
// fixed slots on every page. Every chart has a text alternative and a "View as table" toggle with the
// same values; under forced colours or high contrast the fills get a texture, so identity never rests
// on colour alone. vue-echarts disposes the instance on unmount and resizes it (throttled 100 ms).
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import UiButton from '../primitives/UiButton.vue';
import UiDataTable from '../primitives/UiDataTable.vue';
import UiErrorState from '../primitives/UiErrorState.vue';
import UiSkeleton from '../primitives/UiSkeleton.vue';
import type { DataColumn } from '../primitives/data-table';
import {
  buildOption,
  chartSummary,
  chartTable,
  defaultFormat,
  MAX_SERIES,
  specProblem,
  type ChartSpec,
  type ChartTheme,
  type ValueFormat,
} from './chart';

const props = withDefaults(
  defineProps<{
    spec: ChartSpec;
    /** Names the chart (its accessible name and the table caption). */
    title: string;
    /** CSS height of the plot. */
    height?: string;
    format?: ValueFormat;
    loading?: boolean;
    /** The card around the chart already shows its name: keep the caption for screen readers only. */
    captionHidden?: boolean;
    /** Pixels. A plot narrower than this scrolls sideways (caption and table toggle stay in place). */
    minPlotWidth?: number;
  }>(),
  { height: '320px', format: defaultFormat, loading: false, captionHidden: false, minPlotWidth: 0 },
);

const VChart = defineAsyncComponent({
  loader: () => import('./echarts').then((m) => m.default),
  loadingComponent: UiSkeleton,
  errorComponent: UiErrorState,
});

const root = ref<HTMLElement | null>(null);
const theme = ref<ChartTheme | null>(null);
const decal = ref(false);
const reducedMotion = ref(false);
const showTable = ref(false);
const width = ref(0);
let resizeObserver: ResizeObserver | null = null;
const tableId = useId();

function readTheme(el: HTMLElement): ChartTheme {
  const css = getComputedStyle(el);
  const token = (name: string): string => css.getPropertyValue(name).trim();
  return {
    series: Array.from({ length: MAX_SERIES }, (_, i) => token(`--jv-chart-${String(i + 1)}`)),
    text: token('--jv-color-text-primary'),
    muted: token('--jv-color-text-muted'),
    grid: token('--jv-chart-grid'),
    axis: token('--jv-chart-axis'),
    surface: token('--jv-color-bg-surface'),
    fontFamily: token('--jv-font-family-base'),
    fontSize: Number.parseFloat(token('--jv-font-size-sm')) || 12,
  };
}

const queries: { list: MediaQueryList; set: (on: boolean) => void }[] = [];
function watchMedia(query: string, set: (on: boolean) => void): void {
  if (typeof window.matchMedia !== 'function') return;
  const list = window.matchMedia(query);
  set(list.matches);
  const entry = { list, set };
  list.addEventListener('change', onMediaChange);
  queries.push(entry);
}
function onMediaChange(): void {
  for (const q of queries) q.set(q.list.matches);
}

onMounted(() => {
  if (root.value) {
    theme.value = readTheme(root.value);
    width.value = root.value.clientWidth;
    // The legend can wrap differently at a new width (layout only: the chart itself resizes on its own).
    resizeObserver = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0);
      if (w && Math.abs(w - width.value) >= 16) width.value = w;
    });
    resizeObserver.observe(root.value);
  }
  const contrast = { forced: false, more: false };
  watchMedia('(forced-colors: active)', (on) => {
    contrast.forced = on;
    decal.value = contrast.forced || contrast.more;
  });
  watchMedia('(prefers-contrast: more)', (on) => {
    contrast.more = on;
    decal.value = contrast.forced || contrast.more;
  });
  watchMedia('(prefers-reduced-motion: reduce)', (on) => (reducedMotion.value = on));
});
onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
  for (const q of queries) q.list.removeEventListener('change', onMediaChange);
  queries.length = 0;
});

const problem = computed(() => specProblem(props.spec));
const empty = computed(() => !problem.value && props.spec.categories.length === 0);
const option = computed(() =>
  theme.value && !problem.value
    ? buildOption(props.spec, theme.value, {
        format: props.format,
        decal: decal.value,
        reducedMotion: reducedMotion.value,
        width: width.value,
      })
    : null,
);
const summary = computed(() => `${props.title}. ${chartSummary(props.spec)}`);
const table = computed(() => chartTable(props.spec, props.format));
const tableColumns = computed<DataColumn[]>(() =>
  table.value.columns.map((c) => ({ key: c.key, label: c.label, align: c.numeric ? 'end' : 'start' })),
);
const cellText = (row: { cells: Record<string, string> }, column: DataColumn): string => row.cells[column.key] ?? '';
</script>

<template>
  <figure ref="root" class="ui-chart">
    <!-- figcaption must be the figure's first (or last) child: the toggle is placed beside it (top right). -->
    <figcaption class="ui-chart__title">
      <span :class="{ 'jv-visually-hidden': captionHidden }">{{ title }}</span>
    </figcaption>
    <UiButton
      v-if="!problem && !empty && !loading"
      class="ui-chart__toggle jv-no-print"
      size="sm"
      variant="ghost"
      :aria-expanded="showTable"
      :aria-controls="tableId"
      @click="showTable = !showTable"
    >
      {{ showTable ? 'Hide table' : 'View as table' }}
    </UiButton>

    <UiSkeleton v-if="loading" :height="height" />
    <p v-else-if="problem" class="ui-chart__message" role="alert">This chart can't be shown: {{ problem }}</p>
    <p v-else-if="empty" class="ui-chart__message">No data to show.</p>
    <div
      v-else-if="minPlotWidth"
      class="ui-chart__scroll"
      role="group"
      tabindex="0"
      :aria-label="`${title}, scrolls sideways`"
    >
      <div class="ui-chart__plot" role="img" :aria-label="summary" :style="{ height, minWidth: `${minPlotWidth}px` }">
        <VChart v-if="option" :option="option" :autoresize="{ throttle: 100 }" aria-hidden="true" />
      </div>
    </div>
    <div v-else class="ui-chart__plot" role="img" :aria-label="summary" :style="{ height }">
      <VChart v-if="option" :option="option" :autoresize="{ throttle: 100 }" aria-hidden="true" />
    </div>

    <div v-if="showTable && !problem && !empty && !loading" :id="tableId" class="ui-chart__table">
      <UiDataTable :caption="title" :columns="tableColumns" :rows="table.rows" :cell-text="cellText" />
    </div>
  </figure>
</template>

<style scoped lang="scss">
.ui-chart {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-2);
  min-width: 0;
  margin: 0;
}

// Caption row is as tall as the toggle and leaves room for it on the right.
.ui-chart__title {
  display: flex;
  align-items: center;
  min-height: 32px;
  padding-right: 8.5rem;
  font-weight: 600;
  color: var(--jv-color-text-primary);
}

.ui-chart__toggle {
  position: absolute;
  top: 0;
  right: 0;
}

.ui-chart__scroll {
  overflow-x: auto;
  min-width: 0;

  &:focus-visible {
    outline: 2px solid var(--jv-color-focus-ring);
    outline-offset: 2px;
  }
}

.ui-chart__plot {
  width: 100%;
  min-width: 0;
}

.ui-chart__message {
  margin: 0;
  padding: var(--jv-space-5) 0;
  color: var(--jv-color-text-muted);
  text-align: center;
}
</style>
