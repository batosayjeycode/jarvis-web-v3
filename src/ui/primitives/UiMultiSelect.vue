<script setup lang="ts">
// Multi-select (roadmap P1-UI-05): flat, grouped or tree. A trigger shows the placeholder, the
// single label or "N selected"; the popover has search, Select all / Clear and the options.
// `remote`: the page filters (emits `search`, debounced) and passes options from TanStack Query.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui';
import UiIcon from './UiIcon.vue';
import UiSpinner from './UiSpinner.vue';
import MultiSelectList from './MultiSelectList.vue';
import MultiSelectTree from './MultiSelectTree.vue';
import MultiSelectToolbar from './MultiSelectToolbar.vue';
import {
  collapseValue,
  expandValue,
  filterOptions,
  leavesOf,
  selectAllFlat,
  summaryLabel,
  type MultiOption,
  type TreeValueMode,
} from './multi-select';
import { useFormField } from './form-field';
import { useUiId } from './composables/useId';

const model = defineModel<string[]>({ default: () => [] });
const props = withDefaults(
  defineProps<{
    options: readonly MultiOption[];
    mode?: 'flat' | 'tree';
    treeValue?: TreeValueMode;
    placeholder?: string;
    /** Accessible name outside a UiFormField; also names the list. */
    label?: string;
    searchable?: boolean;
    remote?: boolean;
    loading?: boolean;
    disabled?: boolean;
    invalid?: boolean;
    side?: 'top' | 'bottom';
    virtualizeAbove?: number;
    searchDebounce?: number;
  }>(),
  {
    mode: 'flat',
    treeValue: 'branch-priority',
    placeholder: 'Select…',
    label: 'Options',
    searchable: true,
    remote: false,
    loading: false,
    disabled: false,
    invalid: false,
    side: 'bottom',
    virtualizeAbove: 200,
    searchDebounce: 300,
  },
);
const emit = defineEmits<{ search: [query: string] }>();

const field = useFormField({ id: useUiId('multiselect'), invalid: () => props.invalid, required: () => false });
const open = ref(false);
const query = ref('');

const visible = computed(() => (props.remote ? [...props.options] : filterOptions(props.options, query.value)));
const summary = computed(() => summaryLabel(props.options, model.value, props.placeholder));

// Tree mode works on the set of selected leaves; the model holds branch-priority or leaf values.
const leaves = computed({
  get: () => expandValue(props.options, model.value),
  set: (next: Set<string>) => {
    model.value = collapseValue(props.options, next, props.treeValue);
  },
});

const selectableCount = computed(() =>
  props.mode === 'tree' ? visible.value.flatMap(leavesOf).length : visible.value.filter((o) => !o.disabled).length,
);
function selectAll(): void {
  if (props.mode === 'tree') leaves.value = new Set([...leaves.value, ...visible.value.flatMap(leavesOf)]);
  else model.value = selectAllFlat(visible.value, model.value);
}
function clear(): void {
  model.value = [];
}

let timer: ReturnType<typeof setTimeout> | undefined;
watch(query, (q) => {
  if (!props.remote) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    emit('search', q);
  }, props.searchDebounce);
});
watch(open, (isOpen) => {
  if (!isOpen) query.value = '';
});
onBeforeUnmount(() => {
  clearTimeout(timer);
});
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger
      :id="field.id"
      class="jv-input ui-ms__trigger"
      :class="{ 'ui-ms__trigger--placeholder': !model.length }"
      :disabled="disabled"
      :aria-label="field.labelled ? undefined : label"
      :aria-describedby="field.describedBy.value"
      :aria-invalid="field.invalid.value || undefined"
    >
      <span class="ui-ms__summary">{{ summary }}</span>
      <UiIcon name="chevron-down" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent :side="side" :side-offset="4" align="start" class="ui-ms__content">
        <MultiSelectTree
          v-if="mode === 'tree'"
          v-model="leaves"
          v-model:query="query"
          :options="visible"
          :label="label"
          :searchable="searchable"
        >
          <template #toolbar>
            <MultiSelectToolbar
              :selected="model.length"
              :selectable="selectableCount"
              @select-all="selectAll"
              @clear="clear"
            />
          </template>
          <template #empty>
            <p v-if="loading" class="ui-ms__empty"><UiSpinner label="Loading options" /></p>
            <p v-else-if="!visible.length" class="ui-ms__empty" role="status">No options found</p>
          </template>
        </MultiSelectTree>
        <MultiSelectList
          v-else
          v-model="model"
          v-model:query="query"
          :options="visible"
          :label="label"
          :searchable="searchable"
          :virtualize="visible.length > virtualizeAbove"
        >
          <template #toolbar>
            <MultiSelectToolbar
              :selected="model.length"
              :selectable="selectableCount"
              @select-all="selectAll"
              @clear="clear"
            />
          </template>
          <template #empty>
            <p v-if="loading" class="ui-ms__empty"><UiSpinner label="Loading options" /></p>
            <p v-else-if="!visible.length" class="ui-ms__empty" role="status">No options found</p>
          </template>
        </MultiSelectList>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style lang="scss">
@use './multi-select';
</style>
