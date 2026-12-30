<script setup lang="ts">
// One card of a report page: an optional heading (a chart card leaves it to the chart's own caption) with an
// optional #actions slot, then a skeleton while its data loads, its own error with Try again, or the content.
// Cards fill their grid cell, so cards in a row share one height.
import { computed } from 'vue';
import UiErrorState from './UiErrorState.vue';
import UiSkeleton from './UiSkeleton.vue';

const props = withDefaults(
  defineProps<{ title?: string; loading: boolean; error: unknown; skeletonHeight?: string }>(),
  { title: '', skeletonHeight: '200px' },
);
defineEmits<{ retry: [] }>();

const status = computed(() => (props.error as { response?: { status?: number } } | null)?.response?.status ?? null);
const detail = computed(() => (props.error instanceof Error ? props.error.message : undefined));
</script>

<template>
  <!-- Not a named region: a table inside already names its own scroll region (axe landmark-unique). -->
  <section class="ui-report-card" :aria-busy="loading || undefined">
    <div v-if="title || $slots['actions']" class="ui-report-card__head">
      <h2 v-if="title" class="ui-report-card__title">{{ title }}</h2>
      <div v-if="$slots['actions']" class="ui-report-card__actions"><slot name="actions" /></div>
    </div>
    <UiSkeleton v-if="loading" :height="skeletonHeight" />
    <UiErrorState
      v-else-if="error"
      :status="status"
      v-bind="detail && !status ? { description: detail } : {}"
      @retry="$emit('retry')"
    />
    <slot v-else />
  </section>
</template>

<style scoped lang="scss">
.ui-report-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  padding: var(--jv-space-4);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-lg);
  background: var(--jv-color-bg-surface);
  box-shadow: var(--jv-shadow-xs);
}

.ui-report-card__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: space-between;
  min-height: 32px;
  margin: 0 0 var(--jv-space-3);
}

.ui-report-card__actions {
  display: flex;
  gap: var(--jv-space-2);
  align-items: center;
}

.ui-report-card__title {
  margin: 0;
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-base);
  font-weight: var(--jv-font-weight-heading);
}
</style>
