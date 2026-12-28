<script setup lang="ts">
// "Results from HH:MM" and the "Filters changed" note under a report form (same wording as the other pages).
import { computed } from 'vue';

const props = defineProps<{ updatedAt: number | null; changed: boolean; action?: string }>();
const time = computed(() =>
  props.updatedAt ? new Date(props.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
);
</script>

<template>
  <p class="ga-status" aria-live="polite">
    <template v-if="time">Results from {{ time }}</template>
  </p>
  <p v-if="changed" class="ga-status__changed" role="status">
    Filters changed. These results are for your previous search; press {{ action ?? 'Search' }} to update them.
  </p>
</template>

<style scoped lang="scss">
.ga-status {
  min-height: 1.5em;
  margin: 0 0 var(--jv-space-2);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.ga-status__changed {
  margin: 0 0 var(--jv-space-2);
  padding: var(--jv-space-2) var(--jv-space-3);
  border-left: 3px solid var(--jv-color-action-info);
  background: var(--jv-color-bg-subtle);
  color: var(--jv-color-text);
  font-size: var(--jv-font-size-sm);
}
</style>
