<script setup lang="ts">
// Shared by both UiMultiSelect modes: every selection as a removable tag with the live count and Clear all,
// then Select all for the options in view.
import UiTag from './UiTag.vue';

defineProps<{ tags: readonly { value: string; label: string }[]; selectable: number }>();
const emit = defineEmits<{ 'select-all': []; clear: []; remove: [value: string] }>();
</script>

<template>
  <div v-if="tags.length" class="ui-ms__selected">
    <div class="ui-ms__selected-head">
      <span class="ui-ms__count" aria-live="polite">{{ tags.length }} selected</span>
      <button type="button" class="ui-ms__link" @click="emit('clear')">Clear</button>
    </div>
    <ul class="ui-ms__selected-tags" aria-label="Selected">
      <li v-for="t in tags" :key="t.value">
        <UiTag :label="t.label" removable :remove-label="`Remove ${t.label}`" @remove="emit('remove', t.value)" />
      </li>
    </ul>
  </div>
  <div class="ui-ms__toolbar">
    <button type="button" class="ui-ms__link" :disabled="!selectable" @click="emit('select-all')">
      Select all ({{ selectable }})
    </button>
  </div>
</template>
