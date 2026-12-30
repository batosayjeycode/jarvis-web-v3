<script setup lang="ts">
// One report's section: its heading, then a skeleton while it loads, its own error with Try again, or the
// content. Sections load independently, so a slow or failed report never hides the others.
import { computed } from 'vue';
import { UiErrorState, UiSkeleton } from '@/ui/primitives';

const props = withDefaults(
  defineProps<{ title: string; loading: boolean; error: unknown; skeletonHeight?: string }>(),
  { skeletonHeight: '200px' },
);
defineEmits<{ retry: [] }>();

const status = computed(() => (props.error as { response?: { status?: number } } | null)?.response?.status ?? null);
const detail = computed(() => (props.error instanceof Error ? props.error.message : undefined));
</script>

<template>
  <!-- Not a named region: a table inside already names its own scroll region (axe landmark-unique). -->
  <section class="soco-section" :aria-busy="loading || undefined">
    <h2 class="soco-section__title">{{ title }}</h2>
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
  min-width: 0;
}

.soco-section__title {
  margin: 0 0 var(--jv-space-3);
  font-size: var(--jv-font-size-base);
  font-weight: var(--jv-font-weight-heading);
}
</style>
