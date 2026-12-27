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
    <UiIcon :name="variant === 'no-match' ? 'filter' : 'info'" :size="32" />
    <p class="jv-state__title">
      {{ title ?? (variant === 'no-match' ? 'No results match your filters' : 'No data yet') }}
    </p>
    <p v-if="description" class="ui-state__text">{{ description }}</p>
    <UiButton v-if="variant === 'no-match'" variant="primary" @click="emit('clear-filters')">Clear filters</UiButton>
    <slot name="action" />
  </div>
</template>

<style scoped lang="scss">
.ui-state__text {
  max-width: 48ch;
  margin: 0;
}
</style>
