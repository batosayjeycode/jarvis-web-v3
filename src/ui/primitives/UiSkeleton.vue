<script setup lang="ts">
// Placeholder with the exact size of what it stands for, so the layout does not jump on load.
withDefaults(defineProps<{ width?: string; height?: string; circle?: boolean }>(), {
  width: '100%',
  height: '16px',
  circle: false,
});
</script>

<template>
  <span
    class="jv-skeleton ui-skeleton"
    :style="{ width, height, borderRadius: circle ? '50%' : undefined }"
    aria-hidden="true"
  ></span>
</template>

<style scoped lang="scss">
.ui-skeleton {
  display: block;
}
</style>
