<script setup lang="ts">
// All Sociolla > Search Report (legacy all-sociolla/search-report.vue, route AllSociollaSearchReport): the most
// searched keywords of a period with their clicks, and their searches per day, month or year. See ../README.md.
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import {
  UiCard,
  UiDataTable,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiPagination,
  UiReportCard,
  UiResultsSummary,
  UiStaleNotice,
  type DataSort,
  type ResultsSummaryItem,
  UiTableSearch,
} from '@/ui/primitives';
import { UiChart } from '@/ui/chart';
import { formatDisplayDate } from '@/platform/format/date-presets';
import { formatPrice } from '@/platform/format/number';
import { startCase } from '@/platform/format/text';
import SearchReportFilters from '../components/SearchReportFilters.vue';
import { MENU_NAME, useSearchReport } from '../composables/useSearchReport';
import { PERS, type SearchFilters } from '../model/filters';
import { KEYWORD_COLUMNS, keywordCellText, timelineChart, type KeywordRow } from '../model/report';

const page = useSearchReport();
const { report, table } = page;

const configLink = `/general-config/user-role-permission-menu?menu_name=${MENU_NAME}`;

const filterModel = computed<SearchFilters>({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = v;
  },
});

const searched = computed(() => page.applied.value?.filters ?? null);
const stale = computed(() => page.filtersChanged.value && !report.isLoading.value);

/** What the shown results were searched with. */
const summary = computed<ResultsSummaryItem[]>(() => {
  const f = searched.value;
  if (!f) return [];
  return [
    { label: 'Logged At', icon: 'calendar', value: `${formatDisplayDate(f.start)} – ${formatDisplayDate(f.end)}` },
    { label: 'Keyword', icon: 'search', value: f.keywords.length ? f.keywords.join(', ') : 'All' },
    {
      label: 'Tracker Source',
      icon: 'filter',
      value: f.platforms.length ? f.platforms.map(startCase).join(', ') : 'All',
    },
    { label: 'Top', icon: 'list-box', value: f.topN.trim() },
    { label: 'Per', icon: 'refresh', value: PERS.find((p) => p.value === f.per)?.label ?? f.per },
  ];
});

const chart = computed(() => {
  const f = searched.value;
  const data = report.data.value;
  return f && data ? timelineChart(data.timeline, { start: f.start, end: f.end, per: f.per }) : null;
});
const format = (v: number): string => formatPrice(v);
const cellText = (row: KeywordRow, column: { key: string }): string => keywordCellText(row, column.key);
// Rows before the keyword: a search with no match keeps the table (and its search box) in place.
const hasRows = computed(() => table.rowCount.value > 0);
</script>

<template>
  <div class="search-report jv-page">
    <UiPageHeader
      title="Search Report"
      description="The most searched keywords, how often a suggestion was clicked, and searches over time."
    >
      <template v-if="page.canConfigure.value" #actions>
        <RouterLink :to="configLink" class="jv-button">
          <UiIcon name="cogs" :size="16" />
          Config Permission
        </RouterLink>
      </template>
    </UiPageHeader>

    <p v-if="!page.canRead.value" class="search-report__none">You don't have access to the search report.</p>
    <template v-else>
      <UiCard>
        <SearchReportFilters
          v-model="filterModel"
          :time-zone="page.timeZone.value"
          :tracker-sources="page.trackerSources.data.value ?? []"
          :tracker-sources-loading="page.trackerSources.isLoading.value"
          :top-error="page.topError.value"
          :searching="report.isLoading.value"
          @search="page.submit"
          @reset="page.reset"
        />
      </UiCard>

      <UiCard v-if="!page.applied.value">
        <UiEmptyState
          variant="first-time"
          title="Choose a period and filters, then press Search"
          description="Shows the most searched keywords with their clicks, and how often each was searched per day, month or year."
        />
      </UiCard>

      <div v-else class="search-report__results">
        <div class="search-report__summary">
          <UiResultsSummary :items="summary" :updated-at="report.updatedAt.value" :stale="stale" />
          <UiStaleNotice v-if="stale" />
        </div>

        <div class="search-report__grid">
          <UiReportCard
            :loading="report.isLoading.value"
            :error="report.error.value"
            skeleton-height="400px"
            @retry="report.retry"
          >
            <UiChart
              v-if="chart"
              :spec="chart.spec"
              title="Search Keyword Per Period"
              height="360px"
              :format="format"
            />
            <p v-if="chart && chart.total > chart.shown" class="search-report__note">
              The chart shows the {{ chart.shown }} most searched of {{ chart.total }} keywords; the table lists all of
              them.
            </p>
            <template v-if="!chart">
              <p class="search-report__chart-title">Search Keyword Per Period</p>
              <p class="search-report__empty">No searches match these filters.</p>
            </template>
          </UiReportCard>

          <UiReportCard
            title="Top Keywords"
            :loading="report.isLoading.value"
            :error="report.error.value"
            skeleton-height="400px"
            @retry="report.retry"
          >
            <template v-if="hasRows">
              <UiDataTable
                :highlight="table.keyword.value"
                class="search-report__table"
                :sort="table.sort.value"
                :columns="KEYWORD_COLUMNS"
                :rows="table.visibleRows.value"
                :cell-text="cellText"
                caption="Top Keywords"
                @update:sort="(v: DataSort | null) => table.setSort(v)"
              >
                <template #toolbar>
                  <UiTableSearch
                    :model-value="table.keyword.value"
                    :matching="table.total.value"
                    :total="table.rowCount.value"
                    label="Search keywords"
                    @update:model-value="table.setKeyword"
                  />
                </template>
              </UiDataTable>
              <UiPagination
                :page="table.page.value"
                :page-size="table.pageSize.value"
                :total="table.total.value"
                label="Top Keywords pages"
                :max-page-size="100"
                @update:page="(v: number) => table.setPage(v)"
                @update:page-size="(v: number) => table.setPageSize(v)"
                @notice="page.notify"
              />
            </template>
            <p v-else class="search-report__empty">No searches match these filters.</p>
          </UiReportCard>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.search-report__none,
.search-report__empty {
  margin: 0;
  color: var(--jv-color-text-muted);
}

.search-report__results {
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-4);
}

.search-report__summary {
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-3);

  :deep(.ui-stale-notice) {
    margin: 0;
  }
}

// Chart and table side by side from desktop (legacy: two halves), each a card of the row's height.
.search-report__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--jv-space-4);

  @include bp.up(desktop) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.search-report__chart-title {
  margin: 0 0 var(--jv-space-3);
  color: var(--jv-color-text-strong);
  font-weight: var(--jv-font-weight-heading);
}

.search-report__note {
  margin: var(--jv-space-2) 0 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

// Long keywords wrap between words (a single very long word may still break) instead of widening the table.
.search-report__table :deep(.ui-table__table) {
  width: 100%;
}

.search-report__table :deep(td:nth-child(2)) {
  white-space: normal;
  overflow-wrap: break-word;
}
</style>
