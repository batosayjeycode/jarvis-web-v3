<script setup lang="ts">
// Two empty states: `first-time` (nothing exists yet; the page passes a CTA only if the user may
// act) and `no-match` (filters exclude everything; one click clears them).
import UiButton from './UiButton.vue';
import UiIcon from './UiIcon.vue';

withDefaults(defineProps<{ variant?: 'first-time' | 'no-match'; title?: string; description?: string }>(), {
  variant: 'no-match',
});
const emit = defineEmits<{ 'clear-filters': [] }>();
</script>

<template>
  <div class="jv-state" role="status">
    <span class="ui-state__icon" aria-hidden="true">
      <UiIcon :name="variant === 'no-match' ? 'filter' : 'info'" :size="22" />
    </span>
    <p class="jv-state__title">
      {{ title ?? (variant === 'no-match' ? 'No results match your filters' : 'No data yet') }}
    </p>
    <p v-if="description" class="ui-state__text">{{ description }}</p>
    <UiButton v-if="variant === 'no-match'" variant="primary" @click="emit('clear-filters')">Clear filters</UiButton>
    <slot name="action" />
  </div>
</template>

<style scoped lang="scss">
.ui-state__icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  margin-bottom: var(--jv-space-1);
  border-radius: 50%;
  background: color-mix(in srgb, var(--jv-color-action-primary) 10%, var(--jv-color-bg-surface));
  box-shadow: 0 0 0 6px color-mix(in srgb, var(--jv-color-action-primary) 5%, transparent);
  color: var(--jv-color-action-primary);
}

.ui-state__text {
  max-width: 48ch;
  margin: 0;
}
</style>
