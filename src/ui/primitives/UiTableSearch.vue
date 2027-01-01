<script setup lang="ts">
// Keyword search for a table whose rows are all in the browser: it filters as you type (after a short pause) and
// never asks the server. Says how many rows match, politely, for screen readers too. `disabled` with a `hint`
// while not every row is in memory yet.
import { computed } from 'vue';
import { formatPrice } from '@/platform/format/number';
import UiSearchInput from './UiSearchInput.vue';

const model = defineModel<string>({ default: '' });
const props = withDefaults(
  defineProps<{
    /** Rows matching the keyword. */
    matching: number;
    /** Rows before the keyword. */
    total: number;
    /** Names the box (e.g. "Search Top Sales"). */
    label?: string;
    placeholder?: string;
    disabled?: boolean;
    /** Why it is disabled. */
    hint?: string;
  }>(),
  { label: 'Search this table', placeholder: 'Search all columns', disabled: false, hint: '' },
);

const searching = computed(() => model.value.trim() !== '');
const status = computed(() => {
  if (props.disabled) return props.hint;
  if (!searching.value) return '';
  if (props.matching === 0) return `No rows match “${model.value.trim()}”.`;
  const of = props.matching === props.total ? '' : ` of ${formatPrice(props.total)}`;
  return `${formatPrice(props.matching)}${of} ${props.matching === 1 && !of ? 'row matches' : 'rows match'}`;
});
</script>

<template>
  <div class="ui-table-search" :class="{ 'ui-table-search--active': searching }">
    <div class="ui-table-search__input">
      <UiSearchInput v-model="model" :label="label" :placeholder="placeholder" :disabled="disabled" :debounce="200" />
    </div>
    <p class="ui-table-search__status" role="status" aria-live="polite">{{ status }}</p>
  </div>
</template>

<style scoped lang="scss">
.ui-table-search {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-1) var(--jv-space-3);
  align-items: center;
  min-width: 0;
}

.ui-table-search__input {
  flex: 1 1 220px;
  max-width: 320px;
}

.ui-table-search__status {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);

  &:empty {
    display: none;
  }
}
</style>
