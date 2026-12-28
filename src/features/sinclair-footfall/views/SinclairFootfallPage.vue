<script setup lang="ts">
// Sinclair Footfall (legacy /sinclair/footfall). Layout and composition only; rules live in ../model, state in
// ../composables. Per block (Period, and Period Compare with Compare): a table with Subtotal (this page) and
// Total (whole range) rows, beside a grouped column chart of the same rows. See ../README.md.
import { computed, ref } from 'vue';
import { ExportDialog } from '@/app/export';
import {
  UiCard,
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiPagination,
  UiSkeleton,
  type DataColumn,
  type DataSort,
  UiPageHeader,
  UiIcon,
} from '@/ui/primitives';
import { UiChart } from '@/ui/chart';
import { formatPrice } from '@/platform/format/number';
import FootfallFilters from '../components/FootfallFilters.vue';
import { MENU_NAME, useSinclairFootfall, type FootfallSection } from '../composables/useSinclairFootfall';
import {
  cellText,
  chartSpec,
  footRow,
  headerGroups,
  MAX_CHART_STORES,
  tableColumns,
  type FootfallRow,
} from '../model/report';

const page = useSinclairFootfall();
const exportOpen = ref(false);
const { search } = page;

const configLink = `/general-config/user-role-permission-menu?menu_name=${MENU_NAME}`;

const statusOf = (error: unknown): number | null =>
  (error as { response?: { status?: number } } | null)?.response?.status ?? null;
const errorStatus = computed(() => statusOf(search.error.value));
const errorText = computed(() => (search.error.value instanceof Error ? search.error.value.message : undefined));
const updatedAt = computed(() =>
  search.updatedAt.value
    ? new Date(search.updatedAt.value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '',
);

const filterModel = computed({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = v;
  },
});

const columnsFor = computed(() => tableColumns(page.columns.value));
const groupsFor = computed(() => headerGroups(page.columns.value));
const combined = computed(() => page.columns.value.length > MAX_CHART_STORES);
const hasResults = computed(() => search.status.value === 'success' && page.sections.value.length > 0);

const text = (row: FootfallRow, column: DataColumn): string => cellText(row, column.key);
const foot = (s: FootfallSection): FootfallRow[] => [
  footRow('subtotal', 'Subtotal', s.subtotal),
  footRow('total', 'Total', s.block.total),
];
const sortOf = (s: FootfallSection): DataSort | null => s.table.sort.value;
const chartFor = (s: FootfallSection) => chartSpec(s.block.rows, page.columns.value);
const format = (v: number): string => formatPrice(v);
</script>

<template>
  <div class="footfall jv-page">
    <UiPageHeader title="Footfall" description="Visitors entering and leaving each store over time.">
      <template v-if="page.canConfigure.value" #actions>
        <RouterLink :to="configLink" class="jv-button">
          <UiIcon name="cogs" :size="16" />
          Config Permission
        </RouterLink>
      </template>
    </UiPageHeader>

    <p v-if="!page.canRead.value" class="footfall__none">You don't have access to footfall.</p>
    <UiCard v-else>
      <FootfallFilters
        v-model="filterModel"
        :time-zone="page.timeZone.value"
        :stores="page.stores.data.value ?? []"
        :stores-loading="page.stores.isLoading.value"
        :searching="search.isLoading.value"
        :can-export="page.canExport.value"
        :has-results="hasResults"
        @search="page.submit"
        @reset="page.reset"
        @export="exportOpen = true"
      />
      <hr class="footfall__rule" />

      <p class="footfall__status" aria-live="polite">
        <template v-if="search.status.value === 'success'">Results from {{ updatedAt }}</template>
      </p>
      <p v-if="page.filtersChanged.value && !search.isLoading.value" class="footfall__changed" role="status">
        Filters changed. These results are for your previous search; press Search to update them.
      </p>

      <UiEmptyState
        v-if="search.status.value === 'idle'"
        variant="first-time"
        title="Choose a period and stores, then press Search"
        description="Shows how many visitors entered and left each store, per hour, day, week, month or year."
      />
      <div v-else-if="search.isLoading.value" class="footfall__loading" aria-busy="true">
        <UiSkeleton height="320px" />
        <UiSkeleton height="320px" />
      </div>
      <UiErrorState
        v-else-if="search.status.value === 'error'"
        :status="errorStatus"
        v-bind="errorText && !errorStatus ? { description: errorText } : {}"
        @retry="search.retry"
      />
      <UiEmptyState
        v-else-if="!hasResults"
        variant="no-match"
        title="No data"
        description="No footfall was recorded for these stores in this period. Try another period or other stores."
        @clear-filters="page.reset"
      />
      <section
        v-for="s in page.sections.value"
        v-else
        :key="s.block.key"
        class="footfall__block"
        :aria-labelledby="`footfall-${s.block.key}`"
      >
        <h2 :id="`footfall-${s.block.key}`" class="footfall__heading">{{ s.block.heading }}</h2>
        <div class="footfall__grid">
          <div class="footfall__table">
            <UiDataTable
              :sort="sortOf(s)"
              :columns="columnsFor"
              :header-groups="groupsFor"
              :rows="s.table.visibleRows.value"
              :foot-rows="foot(s)"
              :cell-text="text"
              :caption="s.block.heading"
              @update:sort="(v: DataSort | null) => s.table.setSort(v)"
            />
            <UiPagination
              :page="s.table.page.value"
              :page-size="s.table.pageSize.value"
              :total="s.table.total.value"
              :label="`${s.block.heading} pages`"
              :max-page-size="100"
              @update:page="(v: number) => s.table.setPage(v)"
              @update:page-size="(v: number) => s.table.setPageSize(v)"
              @notice="page.notify"
            />
          </div>
          <div class="footfall__chart">
            <UiChart :spec="chartFor(s)" :title="s.block.chartTitle" :format="format" />
            <p v-if="combined" class="footfall__note">
              The chart combines the {{ page.columns.value.length }} stores; the table shows each store.
            </p>
          </div>
        </div>
      </section>
    </UiCard>
    <ExportDialog v-model:open="exportOpen" :plan="page.exportPlan.value" />
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.footfall__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.footfall__status {
  min-height: 1.5em;
  margin: 0 0 var(--jv-space-2);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.footfall__changed {
  margin: 0 0 var(--jv-space-2);
  padding: var(--jv-space-2) var(--jv-space-3);
  border-left: 3px solid var(--jv-color-action-info);
  background: var(--jv-color-bg-subtle);
  color: var(--jv-color-text);
  font-size: var(--jv-font-size-sm);
}

.footfall__loading,
.footfall__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-5);

  @include bp.up(desktop) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.footfall__block + .footfall__block {
  margin-top: var(--jv-space-6);
}

.footfall__heading {
  margin: 0 0 var(--jv-space-3);
  font-size: var(--jv-font-size-base);
  font-weight: 600;
}

.footfall__table,
.footfall__chart {
  min-width: 0;
}

.footfall__note {
  margin: var(--jv-space-2) 0 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}
</style>
