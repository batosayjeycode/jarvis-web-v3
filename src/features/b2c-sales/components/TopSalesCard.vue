<script setup lang="ts">
// Top Sales (legacy sales-new.vue `top_sales`): brands, default product categories or product variants with
// Qty, NMV and Net Revenue for MP and CP. Rank By loads its rows once per Search; Filter Option narrows the
// loaded rows; each page ends with its Subtotal and the Grand Total from jarvis-api.
import { computed, onBeforeUnmount, ref } from 'vue';
import { formatMoney, formatPercent, formatPrice, isCurrencyColumn } from '@/platform/format/number';
import {
  UiDataTable,
  UiEmptyState,
  UiFormField,
  UiMultiSelect,
  UiPagination,
  UiReportCard,
  UiSelect,
  type DataColumn,
  type DataSort,
  type MultiOption,
  UiTableSearch,
} from '@/ui/primitives';
import type { SalesOperation } from '../composables/useSalesOperation';
import type { TopSales } from '../composables/useTopSales';
import {
  MIN_SEARCH,
  RANK_BY_OPTIONS,
  topColumns,
  topHeaderGroups,
  type TopColumn,
  type TopRow,
} from '../model/top-sales';
import type { RankBy } from '../api/sales-operation';

const props = defineProps<{ page: SalesOperation; top: TopSales }>();
const top = props.top;
const q = top.query;

const TABLET_QUERY = '(min-width: 768px)'; // breakpoints.scss `tablet`
const tabletList = typeof window.matchMedia === 'function' ? window.matchMedia(TABLET_QUERY) : null;
const isTablet = ref(tabletList?.matches ?? true);
const onTabletChange = (e: MediaQueryListEvent): void => {
  isTablet.value = e.matches;
};
tabletList?.addEventListener('change', onTabletChange);
onBeforeUnmount(() => tabletList?.removeEventListener('change', onTabletChange));

const rankModel = computed<string | null>({
  get: () => top.rankBy.value,
  set: (v) => {
    if (v) top.rankBy.value = v as RankBy;
  },
});
const filterOptions = computed<MultiOption[]>(() =>
  top.options.value.map((o) => ({ value: o.value, label: o.label, group: o.group })),
);
const onSearch = (k: string): void => {
  top.keyword.value = k;
};

const columns = computed(() => topColumns(top.rankBy.value));
const byKey = computed(() => new Map(columns.value.map((c) => [c.key, c])));
// Only the first label column stays pinned on phones, so the figures keep room.
const dataColumns = computed<DataColumn[]>(() => [
  { key: 'no', label: 'No', marks: false, sticky: true, width: isTablet.value ? 112 : 64 },
  ...columns.value.map((c, i): DataColumn => {
    if (c.format !== 'text') return { key: c.key, label: c.label, sortable: true, align: 'end' };
    const pinned = isTablet.value || i === 0;
    return pinned
      ? { key: c.key, label: c.label, sortable: true, sticky: true, width: isTablet.value ? (c.width ?? 160) : 130 }
      : { key: c.key, label: c.label, sortable: true };
  }),
]);
const headerGroups = computed(() => topHeaderGroups(top.rankBy.value));

const meta = computed(() => q.data.value?.meta ?? null);
const offset = computed(() => (top.table.page.value - 1) * top.table.pageSize.value);
const visible = computed(() => top.table.visibleRows.value);
const foot = computed<TopRow[]>(() => {
  if (!visible.value.length) return [];
  const out: TopRow[] = [{ id: 'subtotal', cells: top.subtotal.value }];
  if (top.grandTotal.value) out.push({ id: 'total', cells: top.grandTotal.value });
  return out;
});

function format(c: TopColumn, v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === '') return c.format === 'text' ? '-' : '';
  if (c.format === 'percent') return formatPercent(v);
  if (c.format === 'amount') return isCurrencyColumn(meta.value, c.key) ? formatMoney(v, meta.value) : formatPrice(v);
  return String(v);
}
function cellText(row: TopRow, column: DataColumn): string {
  if (column.key === 'no') {
    if (row.id === 'subtotal') return 'Subtotal';
    if (row.id === 'total') return 'Grand Total';
    return String(offset.value + visible.value.indexOf(row) + 1);
  }
  const c = byKey.value.get(column.key);
  if (!c) return '';
  if ((row.id === 'subtotal' || row.id === 'total') && c.format === 'text') return '';
  return format(c, row.cells[column.key]);
}
const cellClass = (row: TopRow): string | undefined =>
  row.id === 'subtotal' || row.id === 'total' ? 'top-sales__foot' : undefined;

const sort = computed<DataSort | null>({
  get: () => top.table.sort.value,
  set: (v) => {
    top.table.setSort(v);
  },
});
const loaded = computed(() => q.isSuccess.value);
const empty = computed(() => loaded.value && !top.rows.value.length);
</script>

<template>
  <UiReportCard title="Top Sales" :loading="false" :error="q.error.value" @retry="q.refetch()">
    <template #actions>
      <UiFormField label="Rank By" class="top-sales__rank">
        <UiSelect v-model="rankModel" :options="RANK_BY_OPTIONS" label="Rank By" />
      </UiFormField>
      <UiFormField
        label="Filter Option"
        :hint="`Type at least ${String(MIN_SEARCH)} characters.`"
        class="top-sales__filter"
      >
        <UiMultiSelect
          v-model="top.filter.value"
          :options="filterOptions"
          remote
          label="Filter Option"
          placeholder="Search the rows below"
          :disabled="!loaded"
          @search="onSearch"
        />
      </UiFormField>
    </template>
    <p class="top-sales__note">Qty, NMV and Net Revenue in this table are always net, whatever the Value Type.</p>
    <UiEmptyState
      v-if="empty"
      variant="first-time"
      :title="top.filter.value.length ? 'No rows match the Filter Option' : 'No sales for these filters'"
      :description="
        top.filter.value.length ? 'Remove an option to see more rows.' : 'Try a longer period or fewer filters.'
      "
    />
    <template v-else>
      <UiDataTable
        v-model:sort="sort"
        :highlight="top.table.keyword.value"
        :columns="dataColumns"
        :header-groups="headerGroups"
        :rows="visible"
        :foot-rows="foot"
        :loading="q.isFetching.value && !loaded"
        :skeleton-rows="6"
        :cell-text="cellText"
        :cell-class="cellClass"
        caption="Top Sales"
        sticky-header
      >
        <template #toolbar>
          <UiTableSearch
            class="jv-no-print"
            :model-value="top.table.keyword.value"
            :matching="top.table.total.value"
            :total="top.table.rowCount.value"
            label="Search Top Sales"
            @update:model-value="top.table.setKeyword"
          />
        </template>
        <template #cell="{ row, column, text }">
          <span
            v-if="column.key === 'product_variant' && row.variant"
            class="top-sales__variant"
            :title="`${row.variant.code}\n${row.variant.name}`"
          >
            <span class="top-sales__code">{{ row.variant.code }}</span>
            <span class="top-sales__name">{{ row.variant.name }}</span>
          </span>
          <template v-else>{{ text }}</template>
        </template>
      </UiDataTable>
      <UiPagination
        v-if="top.rows.value.length"
        class="jv-no-print"
        :page="top.table.page.value"
        :page-size="top.table.pageSize.value"
        :total="top.table.total.value"
        label="Top Sales pages"
        :max-page-size="100"
        @update:page="(v: number) => top.table.setPage(v)"
        @update:page-size="(v: number) => top.table.setPageSize(v)"
      />
    </template>
  </UiReportCard>
</template>

<style scoped lang="scss">
.top-sales__rank {
  min-width: 200px;
}

.top-sales__filter {
  min-width: 260px;
}

.top-sales__note {
  margin: 0 0 var(--jv-space-3);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.top-sales__variant {
  display: grid;
  gap: 2px;
  white-space: normal;
}

.top-sales__code {
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.top-sales__name {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

:deep(.top-sales__foot) {
  font-weight: 600;
}
</style>
