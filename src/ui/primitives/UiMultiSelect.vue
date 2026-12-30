<script setup lang="ts">
// Multi-select (roadmap P1-UI-05): flat, grouped or tree. The control shows the placeholder, or each selected
// option as a tag with a remove button: as many as fit on its one line (it keeps the control height), then
// "+N". The popover lists every selection as removable tags, then search, Select all and the options.
// `remote`: the page filters (emits `search`, debounced) and passes options from TanStack Query.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui';
import UiIcon from './UiIcon.vue';
import UiSpinner from './UiSpinner.vue';
import UiTag from './UiTag.vue';
import MultiSelectList from './MultiSelectList.vue';
import MultiSelectTree from './MultiSelectTree.vue';
import MultiSelectToolbar from './MultiSelectToolbar.vue';
import {
  collapseValue,
  expandValue,
  filterOptions,
  fitTags,
  leavesOf,
  selectAllFlat,
  selectedTags,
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
const tags = computed(() => selectedTags(props.options, model.value));
/** What the open button says to a screen reader once tags show (they are read separately as buttons). */
const spokenSummary = computed(() =>
  tags.value.length === 1
    ? (tags.value[0]?.label ?? '')
    : `${String(tags.value.length)} selected: ${tags.value.map((t) => t.label).join(', ')}`,
);

function remove(value: string): void {
  if (props.mode === 'tree') {
    const next = new Set(leaves.value);
    for (const leaf of expandValue(props.options, [value])) next.delete(leaf);
    leaves.value = next;
  } else model.value = model.value.filter((v) => v !== value);
}

// One line of tags: a hidden row measures every tag (up to MEASURED), then as many as fit are shown.
const MEASURED = 40;
const TAG_GAP = 4; // --jv-space-1
const MORE_WIDTH = 44; // room for "+99"
const control = ref<HTMLElement | null>(null);
const tagRow = ref<HTMLElement | null>(null);
const measurer = ref<HTMLElement | null>(null);
const fit = ref(Number.POSITIVE_INFINITY);
const shownTags = computed(() => tags.value.slice(0, fit.value));
const hiddenTags = computed(() => tags.value.slice(fit.value));
function layout(): void {
  const row = tagRow.value;
  const ruler = measurer.value;
  if (!row || !ruler) return;
  const widths = [...ruler.children].map((el) => (el as HTMLElement).offsetWidth);
  // No layout (a hidden tab, jsdom): show everything rather than guess.
  if (row.clientWidth === 0 || widths.every((w) => w === 0)) {
    fit.value = Number.POSITIVE_INFINITY;
    return;
  }
  const measured = fitTags(widths, row.clientWidth, TAG_GAP, MORE_WIDTH);
  fit.value = measured >= widths.length && tags.value.length > widths.length ? widths.length : measured;
}
let observer: ResizeObserver | undefined;
onMounted(() => {
  if (typeof ResizeObserver === 'function' && control.value) {
    observer = new ResizeObserver(() => {
      layout();
    });
    observer.observe(control.value);
  }
  layout();
});
watch(tags, () => {
  fit.value = Number.POSITIVE_INFINITY;
  void nextTick(layout);
});

// A click on the control's empty space opens the list, like a click on the button; the remove buttons do not.
function onControlClick(event: MouseEvent): void {
  if (props.disabled || open.value) return;
  if ((event.target as Element | null)?.closest('button')) return;
  open.value = true;
}
// Clicks on the control (removing a tag) keep the list open instead of counting as "outside".
function onInteractOutside(event: Event): void {
  const target = event.target as Node | null;
  if (target && control.value?.contains(target)) event.preventDefault();
}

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
  observer?.disconnect();
});
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverAnchor as-child>
      <div
        ref="control"
        class="jv-input ui-ms__control"
        :class="{
          'ui-ms__control--open': open,
          'ui-ms__control--disabled': disabled,
          'ui-ms__control--filled': tags.length > 0,
        }"
        :aria-invalid="field.invalid.value || undefined"
        @click="onControlClick"
      >
        <!-- The open button comes first in the markup (focus order, the field's label), last on screen. -->
        <PopoverTrigger
          :id="field.id"
          class="ui-ms__trigger"
          :class="{ 'ui-ms__trigger--placeholder': !tags.length }"
          :disabled="disabled"
          :aria-label="field.labelled ? undefined : label"
          :aria-describedby="field.describedBy.value"
          :aria-invalid="field.invalid.value || undefined"
        >
          <span v-if="!tags.length" class="ui-ms__summary">{{ placeholder }}</span>
          <span v-else class="jv-visually-hidden">{{ spokenSummary }}</span>
          <UiIcon name="chevron-down" />
        </PopoverTrigger>
        <div v-if="tags.length" ref="tagRow" class="ui-ms__tags">
          <UiTag
            v-for="t in shownTags"
            :key="t.value"
            class="ui-ms__tag"
            :label="t.label"
            :removable="!disabled"
            :remove-label="`Remove ${t.label}`"
            @remove="remove(t.value)"
          />
          <span
            v-if="hiddenTags.length"
            class="ui-ms__more"
            :title="hiddenTags.map((t) => t.label).join(', ')"
            aria-hidden="true"
            >+{{ hiddenTags.length }}</span
          >
        </div>
        <div v-if="tags.length" ref="measurer" class="ui-ms__measure" aria-hidden="true">
          <UiTag v-for="t in tags.slice(0, MEASURED)" :key="t.value" class="ui-ms__tag" :label="t.label" removable />
        </div>
      </div>
    </PopoverAnchor>
    <PopoverPortal>
      <PopoverContent
        :side="side"
        :side-offset="4"
        align="start"
        class="ui-ms__content"
        @interact-outside="onInteractOutside"
      >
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
              :tags="tags"
              :selectable="selectableCount"
              @select-all="selectAll"
              @clear="clear"
              @remove="remove"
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
              :tags="tags"
              :selectable="selectableCount"
              @select-all="selectAll"
              @clear="clear"
              @remove="remove"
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
