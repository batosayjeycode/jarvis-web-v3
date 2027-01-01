<script setup lang="ts">
// SOCO Dashboard (legacy soco/dashboard.vue, route SocoDashboard): users, newsfeed and reviews of a period, each
// with its monthly chart, then the Top product, brand and category by review. See ../README.md.
import { computed, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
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
  type ResultsSummaryItem,
  type DataSort,
  UiTableSearch,
} from '@/ui/primitives';
import { UiChart } from '@/ui/chart';
import { formatDisplayDate } from '@/platform/format/date-presets';
import { formatPrice } from '@/platform/format/number';
import SocoDashboardFilters from '../components/SocoDashboardFilters.vue';
import ReportList from '../components/ReportList.vue';
import { MENU_NAME, useSocoDashboard, type TopSection } from '../composables/useSocoDashboard';
import { startCase, type SocoFilters } from '../model/filters';
import {
  allTimeItems,
  monthlyChart,
  newsfeedItems,
  NEWSFEED_SERIES,
  reviewItems,
  REVIEW_SERIES,
  topCellText,
  topColumns,
  userItems,
  USER_SERIES,
  type TopRow,
} from '../model/report';

const page = useSocoDashboard();
const { reports } = page;
const route = useRoute();
/** The part of the page the PDF shows (legacy `contentReport`): applied filters, link, reports and Top tables. */
const reportArea = ref<HTMLElement | null>(null);

const configLink = `/general-config/user-role-permission-menu?menu_name=${MENU_NAME}`;

const filterModel = computed<SocoFilters>({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = v;
  },
});

const stale = computed(() => page.filtersChanged.value && !page.loading.value);
const period = computed(() => page.applied.value?.filters ?? null);
const hasResults = computed(() => page.applied.value !== null && !page.loading.value);

/** What the shown results were searched with (legacy "Filter :" line; it is also in the PDF). */
const appliedSummary = computed<ResultsSummaryItem[]>(() => {
  const f = period.value;
  if (!f) return [];
  const places = f.area === 'city' ? f.cities : f.provinces;
  return [
    { label: 'Period', icon: 'calendar', value: `${formatDisplayDate(f.start)} – ${formatDisplayDate(f.end)}` },
    {
      label: 'Acquisition Source',
      icon: 'filter',
      value: f.funnels.length ? f.funnels.map(startCase).join(', ') : 'All',
    },
    {
      label: f.area === 'city' ? 'City' : 'Province',
      icon: 'globe',
      value: places.length ? places.map((p) => p.name).join(', ') : 'All',
    },
  ];
});
const jarvisLink = computed(() => window.location.origin + route.fullPath);
/** Legacy "Data generated on": when the shown results arrived, in the PDF only (the screen has the pill). */
const generatedAt = computed(() => {
  const at = page.updatedAt.value;
  if (at === null) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: page.timeZone.value,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(at));
  const part = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}`;
});

const userChart = computed(() =>
  period.value && reports.user.data.value
    ? monthlyChart(period.value, reports.user.data.value.detail_user, USER_SERIES)
    : null,
);
const newsfeedChart = computed(() =>
  period.value && reports.newsfeed.data.value
    ? monthlyChart(period.value, reports.newsfeed.data.value.period_newsfeed, NEWSFEED_SERIES)
    : null,
);
const reviewChart = computed(() =>
  period.value && reports.review.data.value
    ? monthlyChart(period.value, reports.review.data.value.period_review, REVIEW_SERIES)
    : null,
);
const format = (v: number): string => formatPrice(v);

const columnsOf = (t: TopSection) => topColumns(t.nameLabel);
const cellText = (row: TopRow, column: { key: string }): string => topCellText(row, column.key);
const productLoading = computed(() => reports.product.isLoading.value);
const productError = computed(() => reports.product.error.value);
</script>

<template>
  <div class="soco-dashboard jv-page">
    <UiPageHeader title="Dashboard" description="SOCO users, newsfeed posts and reviews over a period.">
      <template v-if="page.canConfigure.value" #actions>
        <RouterLink :to="configLink" class="jv-button jv-no-print">
          <UiIcon name="cogs" :size="16" />
          Config Permission
        </RouterLink>
      </template>
    </UiPageHeader>

    <p v-if="!page.canRead.value" class="soco-dashboard__none">You don't have access to the SOCO dashboard.</p>
    <template v-else>
      <UiCard class="jv-no-print">
        <SocoDashboardFilters
          v-model="filterModel"
          :time-zone="page.timeZone.value"
          :cities="page.cities.data.value ?? []"
          :provinces="page.provinces.data.value ?? []"
          :sources="page.sources.data.value ?? []"
          :options-loading="{
            cities: page.cities.isLoading.value,
            provinces: page.provinces.isLoading.value,
            sources: page.sources.isLoading.value,
          }"
          :searching="page.loading.value"
          :can-export="page.canExport.value"
          :exporting="page.exportingPdf.value"
          :has-results="hasResults"
          @search="page.submit"
          @reset="page.reset"
          @export="page.exportPdf(reportArea)"
        />
      </UiCard>

      <UiCard v-if="!page.applied.value">
        <UiEmptyState
          variant="first-time"
          title="Choose a period and filters, then press Search"
          description="Shows SOCO users, newsfeed posts and reviews for the period, with the most reviewed products, brands and categories."
        />
      </UiCard>

      <div v-else ref="reportArea" class="soco-dashboard__report" :class="{ 'jv-pdf': page.exportingPdf.value }">
        <div class="soco-dashboard__summary">
          <UiResultsSummary :items="appliedSummary" :updated-at="page.updatedAt.value" :stale="stale" />
          <UiStaleNotice v-if="stale" class="jv-no-print" />
          <!-- Only in the PDF (and on paper), so whoever reads it can open the same report in Jarvis (legacy). -->
          <p class="jv-print-only soco-dashboard__link">
            <template v-if="generatedAt">Data generated on {{ generatedAt }} · </template>Jarvis link: {{ jarvisLink }}
          </p>
        </div>

        <!-- Totals on the first row and charts on the second, so cards in a row share one height. In the markup
             each report's chart follows its totals: on narrow screens the cards stack in that order. -->
        <div class="soco-dashboard__reports">
          <div class="soco-dashboard__stack">
            <UiReportCard
              title="All Time Users Report"
              :loading="reports.userAllTime.isLoading.value"
              :error="reports.userAllTime.error.value"
              skeleton-height="110px"
              @retry="reports.userAllTime.retry"
            >
              <ReportList v-if="reports.userAllTime.data.value" :items="allTimeItems(reports.userAllTime.data.value)" />
            </UiReportCard>
            <UiReportCard
              class="soco-dashboard__grow"
              title="Users Report"
              :loading="reports.user.isLoading.value"
              :error="reports.user.error.value"
              skeleton-height="80px"
              @retry="reports.user.retry"
            >
              <ReportList v-if="reports.user.data.value" :items="userItems(reports.user.data.value)" />
            </UiReportCard>
          </div>
          <UiReportCard
            :loading="reports.user.isLoading.value"
            :error="reports.user.error.value"
            skeleton-height="360px"
            @retry="reports.user.retry"
          >
            <UiChart
              v-if="userChart"
              :spec="userChart"
              title="User Registered & Completed Beauty Profile"
              :format="format"
            />
          </UiReportCard>

          <UiReportCard
            title="Newsfeed Report"
            :loading="reports.newsfeed.isLoading.value"
            :error="reports.newsfeed.error.value"
            skeleton-height="320px"
            @retry="reports.newsfeed.retry"
          >
            <ReportList v-if="reports.newsfeed.data.value" :items="newsfeedItems(reports.newsfeed.data.value)" />
          </UiReportCard>
          <UiReportCard
            :loading="reports.newsfeed.isLoading.value"
            :error="reports.newsfeed.error.value"
            skeleton-height="360px"
            @retry="reports.newsfeed.retry"
          >
            <UiChart v-if="newsfeedChart" :spec="newsfeedChart" title="NewsFeed" :format="format" />
          </UiReportCard>

          <UiReportCard
            title="Review Report"
            :loading="reports.review.isLoading.value"
            :error="reports.review.error.value"
            skeleton-height="200px"
            @retry="reports.review.retry"
          >
            <ReportList v-if="reports.review.data.value" :items="reviewItems(reports.review.data.value)" />
          </UiReportCard>
          <UiReportCard
            :loading="reports.review.isLoading.value"
            :error="reports.review.error.value"
            skeleton-height="360px"
            @retry="reports.review.retry"
          >
            <UiChart v-if="reviewChart" :spec="reviewChart" title="General & Trusted Review" :format="format" />
          </UiReportCard>
        </div>

        <div class="soco-dashboard__tops">
          <UiReportCard
            v-for="t in page.tops"
            :key="t.key"
            :title="t.title"
            :loading="productLoading"
            :error="productError"
            skeleton-height="360px"
            @retry="reports.product.retry"
          >
            <p v-if="t.table.rowCount.value === 0" class="soco-dashboard__empty">No reviews in this period.</p>
            <template v-else>
              <UiDataTable
                :highlight="t.table.keyword.value"
                class="soco-dashboard__top-table"
                :sort="t.table.sort.value"
                :columns="columnsOf(t)"
                :rows="t.table.visibleRows.value"
                :cell-text="cellText"
                :caption="t.title"
                @update:sort="(v: DataSort | null) => t.table.setSort(v)"
              >
                <template #toolbar>
                  <UiTableSearch
                    class="jv-no-print"
                    :model-value="t.table.keyword.value"
                    :matching="t.table.total.value"
                    :total="t.table.rowCount.value"
                    :label="`Search ${t.title}`"
                    @update:model-value="t.table.setKeyword"
                  />
                </template>
              </UiDataTable>
              <UiPagination
                class="jv-no-print"
                :page="t.table.page.value"
                :page-size="t.table.pageSize.value"
                :total="t.table.total.value"
                :label="`${t.title} pages`"
                :max-page-size="100"
                @update:page="(v: number) => t.table.setPage(v)"
                @update:page-size="(v: number) => t.table.setPageSize(v)"
                @notice="page.notify"
              />
            </template>
          </UiReportCard>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.soco-dashboard__none,
.soco-dashboard__empty {
  margin: 0;
  color: var(--jv-color-text-muted);
}

// Filters card, then the report: the summary strip, the report cards and the Top tables, on the page's 16px rhythm.
.soco-dashboard__report {
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-4);
}

.soco-dashboard__summary {
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-3);

  :deep(.ui-stale-notice) {
    margin: 0;
  }
}

.soco-dashboard__link {
  margin: 0;
  font-size: var(--jv-font-size-sm);
  overflow-wrap: anywhere;
}

.soco-dashboard__reports,
.soco-dashboard__tops {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--jv-space-4);
}

// From desktop: three columns (users, newsfeed, reviews) filled top to bottom, totals on row one and charts on
// row two, so each row's cards share a height and the three charts line up.
@mixin report-columns {
  grid-template-rows: auto auto;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-auto-flow: column;
}

.soco-dashboard__reports {
  @include bp.up(desktop) {
    @include report-columns;
  }
}

// Top Product (long names) takes the full width; Brand and Category (short names, same row count) pair below
// it, so neither pair leaves one card twice the other's height.
@mixin top-columns {
  grid-template-columns: repeat(2, minmax(0, 1fr));

  > :first-child {
    grid-column: 1 / -1;
  }
}

.soco-dashboard__tops {
  @include bp.up(desktop) {
    @include top-columns;
  }
}

// The users cell holds two cards (all-time and the period); the second grows so the pair matches its row.
.soco-dashboard__stack {
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-4);
  min-width: 0;
}

.soco-dashboard__stack > :deep(.ui-report-card) {
  height: auto;
}

.soco-dashboard__stack > .soco-dashboard__grow {
  flex: 1 1 auto;
}

// A chart card has no heading of its own: the chart's caption heads it, in the card heading's style.
.soco-dashboard__reports :deep(.ui-chart__title) {
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-base);
  font-weight: var(--jv-font-weight-heading);
}

// Long product names wrap instead of widening the table (legacy: the name column takes what is left).
.soco-dashboard__top-table :deep(.ui-table__table) {
  width: 100%;
}

.soco-dashboard__top-table :deep(td:nth-child(2)) {
  white-space: normal;
  overflow-wrap: anywhere;
}

// The PDF is drawn at the screen's width: keep the desktop columns whatever the window.
.jv-pdf .soco-dashboard__reports {
  @include report-columns;
}

.jv-pdf .soco-dashboard__tops {
  @include top-columns;
}

@media print {
  .soco-dashboard__reports {
    @include report-columns;
  }

  .soco-dashboard__tops {
    @include top-columns;
  }

  .soco-dashboard__reports > *,
  .soco-dashboard__tops > * {
    break-inside: avoid;
  }
}
</style>
