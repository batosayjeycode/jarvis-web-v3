<script setup lang="ts">
// UiMultiSelect, tree mode: Reka Tree for keyboard navigation (arrows, Right/Left expand and
// collapse, type-ahead). Selection is ours (tri-state, see multi-select.ts): Reka's own select is
// cancelled and replaced by a toggle, and each item exposes aria-checked (true/false/mixed).
import { computed, ref, watch } from 'vue';
import { TreeItem, TreeRoot } from 'reka-ui';
import UiHighlight from './UiHighlight.vue';
import UiIcon from './UiIcon.vue';
import { checkState, toggleNode, type MultiOption } from './multi-select';

const leaves = defineModel<Set<string>>({ required: true });
const query = defineModel<string>('query', { required: true });
const props = defineProps<{ options: readonly MultiOption[]; label: string; searchable: boolean }>();

const expanded = ref<string[]>([]);
const branchValues = (list: readonly MultiOption[]): string[] =>
  list.flatMap((o) => (o.children?.length ? [o.value, ...branchValues(o.children)] : []));
// While searching every matching branch is open; clearing the search collapses them again.
watch(
  () => [query.value, props.options] as const,
  ([q]) => {
    expanded.value = q.trim() ? branchValues(props.options) : [];
  },
);

const items = computed(() => [...props.options]);
const mark = (state: string): 'true' | 'false' | 'mixed' =>
  state === 'checked' ? 'true' : state === 'mixed' ? 'mixed' : 'false';

function onSelect(event: Event, option: MultiOption): void {
  event.preventDefault();
  if (!option.disabled) leaves.value = toggleNode(option, leaves.value);
}
</script>

<template>
  <div class="ui-ms-list">
    <input
      v-if="searchable"
      v-model="query"
      type="search"
      class="jv-input ui-ms-list__filter"
      :aria-label="`Search ${label}`"
      placeholder="Search…"
    />
    <slot name="toolbar" />
    <TreeRoot
      v-slot="{ flattenItems }"
      v-model:expanded="expanded"
      :items="items"
      :get-key="(o: MultiOption) => o.value"
      :get-children="(o: MultiOption) => (o.children?.length ? [...o.children] : undefined)"
      class="ui-ms-list__content"
      :aria-label="label"
    >
      <TreeItem
        v-for="item in flattenItems"
        v-slot="{ isExpanded }"
        :key="item._id"
        v-bind="item.bind"
        :disabled="item.value.disabled ?? false"
        class="ui-ms-item"
        :style="{ paddingLeft: `calc(var(--jv-space-2) + ${item.level - 1} * 20px)` }"
        :aria-checked="mark(checkState(item.value, leaves))"
        @select="onSelect($event, item.value)"
      >
        <UiIcon
          v-if="item.hasChildren"
          :name="isExpanded ? 'chevron-down' : 'chevron-right'"
          :size="14"
          class="ui-ms-item__twisty"
        />
        <span v-else class="ui-ms-item__twisty"></span>
        <span class="ui-ms-item__box" :data-state="checkState(item.value, leaves)" aria-hidden="true">
          <UiIcon v-if="checkState(item.value, leaves) === 'checked'" name="check" :size="12" />
          <UiIcon v-else-if="checkState(item.value, leaves) === 'mixed'" name="minus" :size="12" />
        </span>
        <UiHighlight :text="item.value.label" :query="query" />
      </TreeItem>
    </TreeRoot>
    <slot name="empty" />
  </div>
</template>
