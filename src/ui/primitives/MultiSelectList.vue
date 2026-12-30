<script setup lang="ts">
// UiMultiSelect, flat/grouped mode: Reka Listbox (multi, toggle) with its filter input, so arrow
// keys move through options while typing. A chosen option is tinted with a check on the right (no checkboxes). Above `virtualizeAbove` options the list is virtualized
// (group headings then show as a suffix).
import { computed } from 'vue';
import {
  ListboxContent,
  ListboxFilter,
  ListboxGroup,
  ListboxGroupLabel,
  ListboxItem,
  ListboxItemIndicator,
  ListboxRoot,
  ListboxVirtualizer,
} from 'reka-ui';
import UiHighlight from './UiHighlight.vue';
import UiIcon from './UiIcon.vue';
import type { MultiOption } from './multi-select';

const model = defineModel<string[]>({ required: true });
const query = defineModel<string>('query', { required: true });
const props = defineProps<{
  options: readonly MultiOption[];
  virtualize: boolean;
  label: string;
  searchable: boolean;
}>();

const groups = computed(() => {
  const out: { name: string | undefined; options: MultiOption[] }[] = [];
  for (const option of props.options) {
    const last = out.at(-1);
    if (last && last.name === option.group) last.options.push(option);
    else out.push({ name: option.group, options: [option] });
  }
  return out;
});
const values = computed(() => props.options.map((o) => o.value));
const byValue = computed(() => new Map(props.options.map((o) => [o.value, o])));
</script>

<template>
  <ListboxRoot v-model="model" multiple selection-behavior="toggle" highlight-on-hover class="ui-ms-list">
    <ListboxFilter
      v-if="searchable"
      v-model="query"
      auto-focus
      class="jv-input ui-ms-list__filter"
      :aria-label="`Search ${label}`"
      placeholder="Search…"
    />
    <slot name="toolbar" />
    <ListboxContent class="ui-ms-list__content" :aria-label="label">
      <ListboxVirtualizer
        v-if="virtualize"
        v-slot="{ option }"
        :options="values"
        :estimate-size="34"
        :text-content="(v: string) => byValue.get(v)?.label ?? v"
      >
        <ListboxItem :value="option" :disabled="byValue.get(option)?.disabled ?? false" class="ui-ms-item">
          <UiHighlight class="ui-ms-item__label" :text="byValue.get(option)?.label ?? option" :query="query" />
          <span v-if="byValue.get(option)?.group" class="ui-ms-item__group">{{ byValue.get(option)?.group }}</span>
          <ListboxItemIndicator class="ui-ms-item__check"><UiIcon name="check" :size="16" /></ListboxItemIndicator>
        </ListboxItem>
      </ListboxVirtualizer>
      <template v-else>
        <ListboxGroup v-for="(group, gi) in groups" :key="group.name ?? `g${gi}`">
          <ListboxGroupLabel v-if="group.name" class="ui-ms-list__group">{{ group.name }}</ListboxGroupLabel>
          <ListboxItem
            v-for="o in group.options"
            :key="o.value"
            :value="o.value"
            :disabled="o.disabled ?? false"
            class="ui-ms-item"
          >
            <UiHighlight class="ui-ms-item__label" :text="o.label" :query="query" />
            <ListboxItemIndicator class="ui-ms-item__check"><UiIcon name="check" :size="16" /></ListboxItemIndicator>
          </ListboxItem>
        </ListboxGroup>
      </template>
      <slot name="empty" />
    </ListboxContent>
  </ListboxRoot>
</template>
