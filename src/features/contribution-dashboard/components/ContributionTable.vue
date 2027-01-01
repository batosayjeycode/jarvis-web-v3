<script setup lang="ts">
// The contribution table: fixed store columns, colour bands with a legend and spoken descriptions,
// client-side sort with the Grand Total row kept last (in the table footer).
// Phones get narrower store columns (Store Name wraps) so the contribution values stay in view.
import { computed, onBeforeUnmount, ref } from 'vue';
import { UiDataTable, UiTableSearch, type DataColumn, type DataSort } from '@/ui/primitives';
import type { ContributionColumn, ContributionRow } from '../model/table';
import { toneLabel, TONES } from '../model/tones';

const sort = defineModel<DataSort | null>('sort', { default: null });
/** Keyword search over the loaded stores (the page filters `rows`; no request). */
const keyword = defineModel<string>('keyword', { default: '' });
const props = defineProps<{
  columns: readonly ContributionColumn[];
  rows: readonly ContributionRow[];
  loading: boolean;
  caption: string;
  /** Stores matching the keyword, and all stores (default: the stores in `rows`). */
  matching?: number;
  storeCount?: number;
}>();

const STICKY_WIDTHS: Record<string, number> = { store_name: 320, store_alias: 150, store_size: 150 };
const PHONE_WIDTHS: Record<string, number> = { store_name: 140, store_alias: 120, store_size: 96 };

const TABLET_QUERY = '(min-width: 768px)'; // breakpoints.scss `tablet`
const tabletList = typeof window.matchMedia === 'function' ? window.matchMedia(TABLET_QUERY) : null;
const isTablet = ref(tabletList?.matches ?? true);
const onTabletChange = (e: MediaQueryListEvent): void => {
  isTablet.value = e.matches;
};
tabletList?.addEventListener('change', onTabletChange);
onBeforeUnmount(() => tabletList?.removeEventListener('change', onTabletChange));

const dataColumns = computed<DataColumn[]>(() =>
  props.columns.map((c) => {
    const width = (isTablet.value ? STICKY_WIDTHS : PHONE_WIDTHS)[c.key];
    return {
      key: c.key,
      label: c.label,
      sortable: true,
      ...(width ? { sticky: true, width } : { align: 'end' as const }),
    };
  }),
);
const body = computed(() => props.rows.filter((r) => !r.grandTotal));
const matchingCount = computed(() => props.matching ?? body.value.length);
const allCount = computed(() => props.storeCount ?? body.value.length);
const foot = computed(() => props.rows.filter((r) => r.grandTotal));

const cellText = (row: ContributionRow, column: DataColumn): string => row.cells[column.key]?.value ?? '';
const toneText = (row: ContributionRow, column: DataColumn): string => {
  const tone = row.cells[column.key]?.tone;
  return tone ? toneLabel(tone) : '';
};
const cellClass = (row: ContributionRow, column: DataColumn): string | undefined => {
  const tone = row.cells[column.key]?.tone;
  return tone ? `contribution-cell contribution-cell--${tone}` : undefined;
};
</script>

<template>
  <div class="contribution-table" :class="{ 'contribution-table--phone': !isTablet }">
    <details class="contribution-table__legend">
      <summary>Colour key: each store compared with the Grand Total</summary>
      <ul>
        <li v-for="t in TONES" :key="t.tone">
          <span class="contribution-swatch" :class="`contribution-cell--${t.tone}`" aria-hidden="true"></span>
          {{ t.label }}
        </li>
      </ul>
    </details>
    <UiDataTable
      v-model:sort="sort"
      :highlight="keyword"
      :columns="dataColumns"
      :rows="body"
      :foot-rows="foot"
      :caption="caption"
      :loading="loading"
      :cell-text="cellText"
      :cell-class="cellClass"
      sticky-header
    >
      <template #toolbar>
        <UiTableSearch v-model="keyword" :matching="matchingCount" :total="allCount" label="Search stores" />
      </template>
      <template #cell="{ row, column, text }">
        {{ text }}
        <span v-if="toneText(row, column)" class="jv-visually-hidden">({{ toneText(row, column) }})</span>
      </template>
    </UiDataTable>
  </div>
</template>

<style scoped lang="scss">
.contribution-table__legend {
  margin-bottom: var(--jv-space-2);
  font-size: var(--jv-font-size-sm);

  summary {
    color: var(--jv-color-text-link);
    cursor: pointer;
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--jv-space-1) var(--jv-space-4);
    margin: var(--jv-space-2) 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: inline-flex;
    gap: var(--jv-space-1);
    align-items: center;
  }
}

// Phones: long store names wrap inside the narrow Store Name column (the only column pinned on phones).
.contribution-table--phone :deep(.ui-table__cell--sticky-first) {
  box-shadow: inset -1px 0 0 var(--jv-color-border); // the edge the other columns scroll under
  white-space: normal;
  overflow-wrap: anywhere;
}

.contribution-swatch {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: var(--jv-radius-sm);
}

$tones: up-1, up-2, up-3, up-4, down-1, down-2, down-3, down-4;

@each $tone in $tones {
  :deep(.contribution-cell--#{$tone}),
  .contribution-cell--#{$tone} {
    background: var(--jv-color-heat-#{$tone}-bg) !important;
    color: var(--jv-color-heat-#{$tone}-fg);
  }
}
</style>
