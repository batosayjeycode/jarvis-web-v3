<script setup lang="ts">
// Loading indicator. With `label` it announces itself (role=status); without, it is decorative
// (used inside a button that already sets aria-busy).
withDefaults(defineProps<{ size?: number; label?: string }>(), { size: 16 });
</script>

<template>
  <span class="ui-spinner" :role="label ? 'status' : undefined" :aria-hidden="label ? undefined : 'true'">
    <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" focusable="false" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="3" opacity="0.25" />
      <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
    </svg>
    <span v-if="label" class="jv-visually-hidden">{{ label }}</span>
  </span>
</template>

<style scoped lang="scss">
.ui-spinner {
  display: inline-flex;

  svg {
    animation: ui-spin 0.8s linear infinite;
  }
}

@keyframes ui-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
