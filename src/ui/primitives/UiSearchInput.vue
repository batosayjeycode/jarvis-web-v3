<script setup lang="ts">
// Search box: the model updates after `debounce` ms of quiet (300 by default), immediately on
// Enter, and is emptied by the clear button or Escape.
import { onBeforeUnmount, ref, watch } from 'vue';
import UiIcon from './UiIcon.vue';
import { useFormField } from './form-field';
import { useUiId } from './composables/useId';

defineOptions({ inheritAttrs: false });

const model = defineModel<string>({ default: '' });
const props = withDefaults(defineProps<{ debounce?: number; label?: string }>(), {
  debounce: 300,
  label: 'Search',
});

const field = useFormField({ id: useUiId('search'), invalid: () => false, required: () => false });
const text = ref(model.value);
let timer: ReturnType<typeof setTimeout> | undefined;

watch(model, (v) => {
  if (v !== text.value) text.value = v;
});

function commit(): void {
  clearTimeout(timer);
  timer = undefined;
  if (model.value !== text.value) model.value = text.value;
}
function onInput(): void {
  clearTimeout(timer);
  timer = setTimeout(commit, props.debounce);
}
function clear(): void {
  text.value = '';
  commit();
}
onBeforeUnmount(() => {
  clearTimeout(timer);
});
</script>

<template>
  <span class="ui-search">
    <UiIcon name="search" class="ui-search__icon" />
    <input
      v-bind="$attrs"
      :id="field.id"
      v-model="text"
      type="search"
      class="jv-input ui-search__control"
      :aria-label="field.labelled ? undefined : label"
      :aria-describedby="field.describedBy.value"
      @input="onInput"
      @keydown.enter.prevent="commit"
      @keydown.esc="text && (clear(), $event.stopPropagation())"
    />
    <button v-if="text" type="button" class="ui-search__clear" aria-label="Clear search" @click="clear">
      <UiIcon name="close" :size="14" />
    </button>
  </span>
</template>

<style scoped lang="scss">
.ui-search {
  position: relative;
  display: block;
}

.ui-search__icon {
  position: absolute;
  top: 50%;
  left: var(--jv-space-3);
  color: var(--jv-color-text-muted);
  transform: translateY(-50%);
  pointer-events: none;
}

.ui-search__control {
  padding-right: 36px;
  padding-left: 36px;

  &::-webkit-search-cancel-button {
    appearance: none;
  }
}

.ui-search__clear {
  position: absolute;
  top: 50%;
  right: var(--jv-space-1);
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: var(--jv-radius-sm);
  background: none;
  color: var(--jv-color-text-muted);
  transform: translateY(-50%);
  cursor: pointer;

  &:hover {
    background: var(--jv-color-bg-row-hover);
  }
}
</style>
