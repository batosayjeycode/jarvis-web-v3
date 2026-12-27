<script setup lang="ts">
// Marks the parts of `text` that match `query` (case-insensitive) with <mark>. `query` may be one term or
// several (every occurrence of each; the longest wins where they overlap). Plain text only: replaces
// legacy v-html highlighting, so labels and data can never inject markup.
import { computed } from 'vue';
import { highlightParts } from './highlight';

const props = withDefaults(defineProps<{ text: string; query?: string | readonly string[] }>(), { query: '' });

const parts = computed(() => highlightParts(props.text, props.query));
</script>

<template>
  <span
    ><template v-for="(part, i) in parts" :key="i"
      ><mark v-if="part.hit" class="ui-highlight">{{ part.text }}</mark
      ><template v-else>{{ part.text }}</template></template
    ></span
  >
</template>

<style scoped lang="scss">
.ui-highlight {
  padding: 0;
  background: var(--jv-color-highlight); // legacy yellow mark
  color: var(--jv-color-text-primary);
}
</style>
