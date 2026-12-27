<script setup lang="ts">
// Related buttons, joined visually and grouped for assistive tech.
defineProps<{ label?: string }>();
</script>

<template>
  <div class="ui-button-group" role="group" :aria-label="label">
    <slot />
  </div>
</template>

<style scoped lang="scss">
.ui-button-group {
  display: inline-flex;

  :slotted(.jv-button:not(:first-child)) {
    margin-left: -1px;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }

  :slotted(.jv-button:not(:last-child)) {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }

  :slotted(.jv-button:focus-visible) {
    position: relative;
    z-index: 1;
  }
}
</style>
