<script setup lang="ts" generic="V extends string">
// One Sales Operation Dashboard chart widget: title, its controls (Split By, a view switch), then a skeleton,
// its own error with Try again, "No data", or the chart. A chart with many bars scrolls sideways instead of
// squeezing them.
import { computed } from 'vue';
import { UiChart, type ChartSpec, type ValueFormat } from '@/ui/chart';
import { UiButton, UiButtonGroup, UiEmptyState, UiReportCard, UiSelect, type SelectOption } from '@/ui/primitives';

const props = withDefaults(
  defineProps<{
    title: string;
    loading: boolean;
    error: unknown;
    spec: ChartSpec | null;
    format: ValueFormat;
    splitOptions?: readonly SelectOption[];
    views?: readonly { value: V; label: string }[];
    height?: string;
    emptyTitle?: string;
    emptyText?: string;
  }>(),
  {
    splitOptions: () => [],
    views: () => [],
    height: '320px',
    emptyTitle: 'No data',
    emptyText: 'Nothing to show for these filters.',
  },
);
const split = defineModel<string>('split', { default: '' });
const view = defineModel<V>('view');
defineEmits<{ retry: [] }>();

const splitModel = computed<string | null>({
  get: () => split.value,
  set: (v) => {
    if (v) split.value = v;
  },
});
/** 24px per bar (grouped bars side by side; stacked bars count once), plus the axis. */
const minWidth = computed(() => {
  const s = props.spec;
  if (!s) return 0;
  const perCategory = s.stacked ? 1 : s.series.length;
  return s.categories.length * perCategory * 24 + 96;
});
</script>

<template>
  <UiReportCard :title="title" :loading="loading" :error="error" skeleton-height="320px" @retry="$emit('retry')">
    <template v-if="$slots['tools'] || (!loading && !error && (splitOptions.length > 1 || views.length > 1))" #actions>
      <UiButtonGroup v-if="!loading && !error && spec && views.length > 1" :label="`${title}: show`">
        <UiButton
          v-for="v in views"
          :key="v.value"
          size="sm"
          :variant="view === v.value ? 'primary' : 'default'"
          :aria-pressed="view === v.value"
          @click="view = v.value"
        >
          {{ v.label }}
        </UiButton>
      </UiButtonGroup>
      <UiSelect
        v-if="!loading && !error && splitOptions.length > 1"
        v-model="splitModel"
        :options="splitOptions"
        size="sm"
        :label="`${title}: split by`"
        class="sod-chart__split"
      />
      <slot name="tools" />
    </template>
    <UiEmptyState v-if="!spec" variant="first-time" :title="emptyTitle" :description="emptyText" />
    <UiChart
      v-else
      :spec="spec"
      :title="title"
      :format="format"
      :height="height"
      :min-plot-width="minWidth"
      caption-hidden
    />
  </UiReportCard>
</template>

<style scoped lang="scss">
.sod-chart__split {
  min-width: 170px;
}
</style>
