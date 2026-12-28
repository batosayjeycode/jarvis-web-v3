<script setup lang="ts">
// One Google Service report table: the rows of the page, optional footer rows, local paging with Display up
// to 100 (legacy). Numbers use legacy cell formats; `marks` highlights a keyword per column.
import { computed } from 'vue';
import { UiDataTable, UiHighlight, UiPagination, type DataColumn, type DataSort } from '@/ui/primitives';
import type { GaRow } from '../api/common';
import { cellText, type GaColumn } from '../model/table';

const props = withDefaults(
  defineProps<{
    columns: readonly GaColumn[];
    rows: readonly GaRow[];
    footRows?: readonly GaRow[];
    caption: string;
    sort: DataSort | null;
    page: number;
    pageSize: number;
    total: number;
    loading?: boolean;
    marks?: Readonly<Record<string, string>>;
    /** Long texts (URLs, titles) wrap instead of widening the table. */
    wrap?: boolean;
  }>(),
  { footRows: () => [], loading: false, marks: () => ({}), wrap: false },
);
const emit = defineEmits<{
  'update:sort': [sort: DataSort | null];
  'update:page': [page: number];
  'update:pageSize': [size: number];
  notice: [message: string];
}>();
defineSlots<{ cell?: (props: { row: GaRow; column: DataColumn; text: string; foot: boolean }) => unknown }>();

/** UiDataTable keys rows by `id`; GA rows have none of their own (or one that is data), so they are wrapped. */
interface Keyed {
  id: string;
  values: GaRow;
}
const keyed = (rows: readonly GaRow[], prefix: string): Keyed[] =>
  rows.map((values, i) => ({ id: `${prefix}${String(i)}`, values }));
const bodyRows = computed(() => keyed(props.rows, `p${String(props.page)}-`));
const footerRows = computed(() => keyed(props.footRows, 'f'));

const byKey = computed(() => new Map(props.columns.map((c) => [c.key, c])));
const text = (row: Keyed, column: DataColumn): string => {
  const col = byKey.value.get(column.key);
  return col ? cellText(row.values, col) : '';
};
const markOf = (key: string): string => props.marks[key] ?? '';
</script>

<template>
  <div class="ga-table" :class="{ 'ga-table--wrap': wrap }">
    <UiDataTable
      :sort="sort"
      :columns="columns"
      :rows="bodyRows"
      :foot-rows="footerRows"
      :cell-text="text"
      :caption="caption"
      :loading="loading"
      @update:sort="(v: DataSort | null) => emit('update:sort', v)"
    >
      <template #cell="slot">
        <slot name="cell" :row="slot.row.values" :column="slot.column" :text="slot.text" :foot="slot.foot">
          <UiHighlight
            v-if="!slot.foot && markOf(slot.column.key)"
            :text="slot.text"
            :query="markOf(slot.column.key)"
          />
          <template v-else>{{ slot.text }}</template>
        </slot>
      </template>
    </UiDataTable>
    <UiPagination
      v-if="total > 0"
      :page="page"
      :page-size="pageSize"
      :total="total"
      :label="`${caption} pages`"
      :max-page-size="100"
      @update:page="(v: number) => emit('update:page', v)"
      @update:page-size="(v: number) => emit('update:pageSize', v)"
      @notice="(m: string) => emit('notice', m)"
    />
  </div>
</template>

<style scoped lang="scss">
.ga-table {
  min-width: 0;
}

// UiDataTable sizes to its content (max-content); wrapping needs the table held to the column's width.
.ga-table--wrap :deep(.ui-table__table) {
  width: 100%;
}

.ga-table--wrap :deep(td) {
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
