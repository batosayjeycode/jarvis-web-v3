<script setup lang="ts">
// Sales Summary (legacy sales-new.vue, Sales Operation Dashboard): one row per platform (per store for an
// offline business unit), or per Group By value. Every row arrives at once; paging, sorting and grouping are
// local, never another request. Each page ends with its Subtotal and the Grand Total (from jarvis-api).
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useClientDataset } from '@/platform/data';
import { isOfflineBusinessUnit, isOnlineBusinessUnit } from '@/platform/country/business-units';
import { formatDisplayDate } from '@/platform/format/date-presets';
import {
  formatDecimal,
  formatMoney,
  formatPercent,
  formatPrice,
  roundAmount,
  type CurrencyMeta,
} from '@/platform/format/number';
import {
  UiDataTable,
  UiEmptyState,
  UiFormField,
  UiMultiSelect,
  UiPagination,
  UiReportCard,
  type DataColumn,
  type DataSort,
  type MultiOption,
  UiTableSearch,
} from '@/ui/primitives';
import {
  groupByOptions,
  groupRows,
  parseGrandTotal,
  parseSummaryRow,
  subtotalOf,
  summaryColumns,
  type CellValue,
  type SummaryColumn,
  type SummaryRow,
} from '../model/summary';
import { periodText } from '../model/filter-info';
import type { SalesOperation } from '../composables/useSalesOperation';

interface TableRow extends SummaryRow {
  kind: 'row' | 'subtotal' | 'total';
}

const props = defineProps<{ page: SalesOperation }>();
const summary = props.page.summary;

const applied = computed(() => summary.applied.value?.filters ?? null);
const offline = computed(() => isOfflineBusinessUnit(applied.value?.businessUnit));
const online = computed(() => isOnlineBusinessUnit(applied.value?.businessUnit));
const meta = computed<CurrencyMeta | null>(() => summary.data.value?.meta ?? null);
const round = (v: number): number => roundAmount(v, meta.value);

// Group By lives in the page state (the Sales Summary export uses it); legacy reads `?groups` on open only.
const groupBy = props.page.groupBy;
const groupOptions = computed<MultiOption[]>(() =>
  groupByOptions(offline.value).map((o) => ({ value: o.value, label: o.label })),
);
// Options a search no longer offers (an online unit has no stores) drop out of the choice.
watch(offline, () => {
  const allowed = new Set(groupOptions.value.map((o) => o.value));
  groupBy.value = groupBy.value.filter((g) => allowed.has(g));
});

const rows = computed(() => (summary.data.value?.rows ?? []).map((r, i) => parseSummaryRow(r, i, meta.value)));
const grouped = computed<TableRow[]>(() =>
  groupRows(rows.value, groupBy.value, round).map((r) => ({ ...r, kind: 'row' as const })),
);
const table = useClientDataset<TableRow>(grouped, { valueFor: (row, key) => row.cells[key] ?? null });
watch([() => summary.data.value, groupBy], () => {
  table.resetView();
});

const columns = computed<SummaryColumn[]>(() =>
  summaryColumns({
    offline: offline.value,
    online: online.value,
    groupBy: groupBy.value,
    mainPeriod: applied.value ? periodText(applied.value.main.start, applied.value.main.end) : '',
    comparePeriod: applied.value ? periodText(applied.value.compare.start, applied.value.compare.end) : '',
  }),
);
// Phones: narrower pinned columns, so the figures keep most of the width (their text wraps).
const TABLET_QUERY = '(min-width: 768px)'; // breakpoints.scss `tablet`
const tabletList = typeof window.matchMedia === 'function' ? window.matchMedia(TABLET_QUERY) : null;
const isTablet = ref(tabletList?.matches ?? true);
const onTabletChange = (e: MediaQueryListEvent): void => {
  isTablet.value = e.matches;
};
tabletList?.addEventListener('change', onTabletChange);
onBeforeUnmount(() => tabletList?.removeEventListener('change', onTabletChange));

const byKey = computed(() => new Map(columns.value.map((c) => [c.key, c])));
const dataColumns = computed<DataColumn[]>(() => [
  { key: 'no', label: 'No', marks: false, sticky: true, width: isTablet.value ? 112 : 64 },
  ...columns.value.map((c) =>
    c.label_column
      ? {
          key: c.key,
          label: c.label,
          sortable: c.sortable,
          sticky: true,
          width: isTablet.value ? (c.width ?? 160) : 112,
        }
      : { key: c.key, label: c.label, sortable: c.sortable, align: 'end' as const },
  ),
]);

const offset = computed(() => (table.page.value - 1) * table.pageSize.value);
const visible = computed(() => table.visibleRows.value);
const foot = computed<TableRow[]>(() => {
  if (!visible.value.length) return [];
  const out: TableRow[] = [{ id: 'subtotal', kind: 'subtotal', cells: subtotalOf(visible.value, round) }];
  const total = parseGrandTotal(summary.data.value?.grandTotal, meta.value);
  if (total) out.push({ id: 'total', kind: 'total', cells: total });
  return out;
});

function format(column: SummaryColumn, value: CellValue): string {
  if (value === null || value === '') return column.format === 'text' ? '-' : '';
  switch (column.format) {
    case 'money':
      return formatMoney(value, meta.value);
    case 'count':
      return formatPrice(value);
    case 'decimal':
      return formatDecimal(value, 2);
    case 'percent':
      return formatPercent(value);
    case 'date':
      return typeof value === 'string' ? formatDisplayDate(value.slice(0, 10)) : String(value);
    default:
      return String(value);
  }
}

function cellText(row: TableRow, column: DataColumn): string {
  if (column.key === 'no') {
    if (row.kind === 'subtotal') return 'Subtotal';
    if (row.kind === 'total') return 'Grand Total';
    return String(offset.value + visible.value.indexOf(row) + 1);
  }
  const col = byKey.value.get(column.key);
  if (!col) return '';
  // The text columns of the Subtotal and Grand Total rows stay empty (the row is named in No).
  if (row.kind !== 'row' && col.label_column) return '';
  return format(col, row.cells[column.key] ?? null);
}
const cellClass = (row: TableRow): string | undefined => (row.kind === 'row' ? undefined : 'sod-summary__foot');

const sort = computed<DataSort | null>({
  get: () => table.sort.value,
  set: (v) => {
    table.setSort(v);
  },
});
const hints = computed(() => columns.value.filter((c) => c.hint));
const searched = computed(() => props.page.applied.value?.filters ?? null);
const canSee = computed(() => (searched.value ? props.page.canSeeSales(searched.value.valueType) : true));
</script>

<template>
  <UiReportCard title="Sales Summary" :loading="false" :error="summary.error.value" @retry="summary.retry">
    <template v-if="rows.length" #actions>
      <UiFormField label="Group By" class="sod-summary__group">
        <UiMultiSelect v-model="groupBy" :options="groupOptions" label="Group By" placeholder="No grouping" />
      </UiFormField>
    </template>
    <UiEmptyState
      v-if="!canSee"
      variant="first-time"
      title="Sales Summary is not available for this Value Type"
      :description="`Your role cannot see ${searched?.valueType ?? ''} sales. Choose another Value Type, or ask an admin for access.`"
    />
    <UiEmptyState
      v-else-if="summary.status.value === 'success' && !rows.length"
      variant="first-time"
      title="No sales for these filters"
      description="Try a longer period or fewer filters."
    />
    <template v-else>
      <UiDataTable
        v-model:sort="sort"
        :highlight="table.keyword.value"
        :columns="dataColumns"
        :rows="visible"
        :foot-rows="foot"
        :loading="summary.isLoading.value"
        :skeleton-rows="6"
        :cell-text="cellText"
        :cell-class="cellClass"
        caption="Sales Summary"
        sticky-header
      >
        <template #toolbar>
          <UiTableSearch
            class="jv-no-print"
            :model-value="table.keyword.value"
            :matching="table.total.value"
            :total="table.rowCount.value"
            label="Search Sales Summary"
            @update:model-value="table.setKeyword"
          />
        </template>
        <template #cell="{ row, column, text }">
          <template v-if="column.key === 'offlinestore_store_alias' && row.storeName">
            <abbr :title="row.storeName" class="sod-summary__store">{{ text }}</abbr>
            <span class="jv-visually-hidden">({{ row.storeName }})</span>
          </template>
          <template v-else>{{ text }}</template>
        </template>
      </UiDataTable>
      <UiPagination
        v-if="rows.length"
        class="jv-no-print"
        :page="table.page.value"
        :page-size="table.pageSize.value"
        :total="table.total.value"
        label="Sales Summary pages"
        :max-page-size="100"
        @update:page="(v: number) => table.setPage(v)"
        @update:page-size="(v: number) => table.setPageSize(v)"
      />
      <details v-if="rows.length" class="sod-summary__guide">
        <summary>How the columns are worked out</summary>
        <dl>
          <template v-for="c in hints" :key="c.key">
            <dt>{{ c.label }}</dt>
            <dd>{{ c.hint }}</dd>
          </template>
        </dl>
      </details>
    </template>
  </UiReportCard>
</template>

<style scoped lang="scss">
.sod-summary__group {
  min-width: 260px;
}

.sod-summary__store {
  text-decoration: underline dotted;
  cursor: help;
}

:deep(.sod-summary__foot) {
  font-weight: 600;
}

.sod-summary__guide {
  margin-top: var(--jv-space-3);
  font-size: var(--jv-font-size-sm);

  summary {
    color: var(--jv-color-text-link);
    cursor: pointer;
  }

  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: var(--jv-space-1) var(--jv-space-3);
    margin: var(--jv-space-2) 0 0;
  }

  dt {
    font-weight: 600;
  }

  dd {
    margin: 0;
    color: var(--jv-color-text-muted);
  }
}
</style>
