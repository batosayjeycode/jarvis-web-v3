<script setup lang="ts">
// Decorative by default (aria-hidden). Pass `label` when the icon alone carries meaning.
import { computed } from 'vue';
import { ICONS, type IconName } from './icons';

const props = withDefaults(defineProps<{ name: IconName; size?: number; label?: string }>(), {
  size: 16,
});
const paths = computed(() => ICONS[props.name]);
</script>

<template>
  <svg
    class="ui-icon"
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    focusable="false"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
  >
    <path v-for="d in paths" :key="d" :d="d" />
  </svg>
</template>

<style scoped lang="scss">
.ui-icon {
  flex: none;
}
</style>
