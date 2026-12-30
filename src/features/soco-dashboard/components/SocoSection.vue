<script setup lang="ts">
// One card of the dashboard: an optional heading (a chart card leaves it to the chart's own caption), then a
// skeleton while its report loads, its own error with Try again, or the content. Reports load independently, so
// a slow or failed one never hides the others. Cards fill their grid cell, so cards in a row share one height.
import { computed } from 'vue';
import { UiErrorState, UiSkeleton } from '@/ui/primitives';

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
  <section class="soco-section" :aria-busy="loading || undefined">
    <h2 v-if="title" class="soco-section__title">{{ title }}</h2>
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
.soco-section {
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

.soco-section__title {
  display: flex;
  align-items: center;
  min-height: 32px;
  margin: 0 0 var(--jv-space-3);
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-base);
  font-weight: var(--jv-font-weight-heading);
}
</style>
