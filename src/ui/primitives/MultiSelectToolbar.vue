<script setup lang="ts">
// Select all / Clear and the live selected count, shared by both UiMultiSelect modes.
defineProps<{ selected: number; selectable: number }>();
const emit = defineEmits<{ 'select-all': []; clear: [] }>();
</script>

<template>
  <div class="ui-ms__toolbar">
    <button
      type="button"
      class="jv-button jv-button--ghost jv-button--sm"
      :disabled="!selectable"
      @click="emit('select-all')"
    >
      Select all ({{ selectable }})
    </button>
    <button type="button" class="jv-button jv-button--ghost jv-button--sm" :disabled="!selected" @click="emit('clear')">
      Clear
    </button>
    <span class="ui-ms__count" aria-live="polite">{{ selected }} selected</span>
  </div>
</template>
