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
  UiResultBar,
  UiStaleNotice,
  type DataSort,
} from '@/ui/primitives';
import { UiChart } from '@/ui/chart';
import { formatDisplayDate } from '@/platform/format/date-presets';
import { formatPrice } from '@/platform/format/number';
import SocoDashboardFilters from '../components/SocoDashboardFilters.vue';
import SocoSection from '../components/SocoSection.vue';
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

/** What the shown results were searched with (legacy "Filter :" line; it is also printed). */
const appliedSummary = computed(() => {
  const f = period.value;
  if (!f) return [];
  const places = f.area === 'city' ? f.cities : f.provinces;
  return [
    { label: 'Period', value: `${formatDisplayDate(f.start)} – ${formatDisplayDate(f.end)}` },
    { label: 'Acquisition Source', value: f.funnels.length ? f.funnels.map(startCase).join(', ') : 'All' },
    {
      label: f.area === 'city' ? 'City' : 'Province',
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
    <UiCard v-else>
      <div class="jv-no-print">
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
        <hr class="soco-dashboard__rule" />
      </div>

      <div ref="reportArea" class="soco-dashboard__report" :class="{ 'jv-pdf': page.exportingPdf.value }">
        <UiResultBar :updated-at="page.updatedAt.value" :stale="stale">
          <dl v-if="appliedSummary.length" class="soco-dashboard__applied">
            <div v-for="item in appliedSummary" :key="item.label">
              <dt>{{ item.label }}</dt>
              <dd>{{ item.value }}</dd>
            </div>
          </dl>
        </UiResultBar>
        <UiStaleNotice v-if="stale" class="jv-no-print" />
        <!-- Only in the PDF (and on paper), so whoever reads it can open the same report in Jarvis (legacy). -->
        <p v-if="page.applied.value" class="jv-print-only soco-dashboard__link">
          <template v-if="generatedAt">Data generated on {{ generatedAt }} · </template>Jarvis link: {{ jarvisLink }}
        </p>

        <UiEmptyState
          v-if="!page.applied.value"
          variant="first-time"
          title="Choose a period and filters, then press Search"
          description="Shows SOCO users, newsfeed posts and reviews for the period, with the most reviewed products, brands and categories."
        />
        <template v-else>
          <div class="soco-dashboard__columns">
            <div class="soco-dashboard__column">
              <SocoSection
                title="All Time Users Report"
                :loading="reports.userAllTime.isLoading.value"
                :error="reports.userAllTime.error.value"
                skeleton-height="140px"
                @retry="reports.userAllTime.retry"
              >
                <ReportList
                  v-if="reports.userAllTime.data.value"
                  :items="allTimeItems(reports.userAllTime.data.value)"
                />
              </SocoSection>
              <SocoSection
                title="Users Report"
                :loading="reports.user.isLoading.value"
                :error="reports.user.error.value"
                skeleton-height="420px"
                @retry="reports.user.retry"
              >
                <template v-if="reports.user.data.value">
                  <ReportList :items="userItems(reports.user.data.value)" />
                  <UiChart
                    v-if="userChart"
                    class="soco-dashboard__chart"
                    :spec="userChart"
                    title="User Registered & Completed Beauty Profile"
                    :format="format"
                  />
                </template>
              </SocoSection>
            </div>
            <div class="soco-dashboard__column">
              <SocoSection
                title="Newsfeed Report"
                :loading="reports.newsfeed.isLoading.value"
                :error="reports.newsfeed.error.value"
                skeleton-height="560px"
                @retry="reports.newsfeed.retry"
              >
                <template v-if="reports.newsfeed.data.value">
                  <ReportList :items="newsfeedItems(reports.newsfeed.data.value)" />
                  <UiChart
                    v-if="newsfeedChart"
                    class="soco-dashboard__chart"
                    :spec="newsfeedChart"
                    title="NewsFeed"
                    :format="format"
                  />
                </template>
              </SocoSection>
            </div>
            <div class="soco-dashboard__column">
              <SocoSection
                title="Review Report"
                :loading="reports.review.isLoading.value"
                :error="reports.review.error.value"
                skeleton-height="480px"
                @retry="reports.review.retry"
              >
                <template v-if="reports.review.data.value">
                  <ReportList :items="reviewItems(reports.review.data.value)" />
                  <UiChart
                    v-if="reviewChart"
                    class="soco-dashboard__chart"
                    :spec="reviewChart"
                    title="General & Trusted Review"
                    :format="format"
                  />
                </template>
              </SocoSection>
            </div>
          </div>

          <div class="soco-dashboard__tops">
            <SocoSection
              v-for="t in page.tops"
              :key="t.key"
              :title="t.title"
              :loading="productLoading"
              :error="productError"
              skeleton-height="360px"
              @retry="reports.product.retry"
            >
              <p v-if="t.table.total.value === 0" class="soco-dashboard__empty">No reviews in this period.</p>
              <template v-else>
                <UiDataTable
                  class="soco-dashboard__top-table"
                  :sort="t.table.sort.value"
                  :columns="columnsOf(t)"
                  :rows="t.table.visibleRows.value"
                  :cell-text="cellText"
                  :caption="t.title"
                  @update:sort="(v: DataSort | null) => t.table.setSort(v)"
                />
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
            </SocoSection>
          </div>
        </template>
      </div>
    </UiCard>
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.soco-dashboard__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.soco-dashboard__none,
.soco-dashboard__empty {
  margin: 0;
  color: var(--jv-color-text-muted);
}

.soco-dashboard__applied {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-1) var(--jv-space-4);
  margin: 0;
  font-size: var(--jv-font-size-sm);

  > div {
    display: flex;
    gap: var(--jv-space-1);
  }

  dt {
    color: var(--jv-color-text-muted);

    &::after {
      content: ':';
    }
  }

  dd {
    margin: 0;
    color: var(--jv-color-text-strong);
    font-weight: var(--jv-font-weight-heading);
  }
}

.soco-dashboard__link {
  margin: 0 0 var(--jv-space-3);
  font-size: var(--jv-font-size-sm);
  overflow-wrap: anywhere;
}

.soco-dashboard__columns,
.soco-dashboard__tops {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-5) var(--jv-space-5);
}

// Users, newsfeed and reviews side by side from desktop (each column keeps its list above its chart).
.soco-dashboard__columns {
  @include bp.up(desktop) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.soco-dashboard__tops {
  @include bp.up(desktop) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.soco-dashboard__tops {
  margin-top: var(--jv-space-6);
}

.soco-dashboard__column {
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-5);
  min-width: 0;
}

.soco-dashboard__chart {
  margin-top: var(--jv-space-4);
}

// Long product names wrap instead of widening the table (legacy: the name column takes what is left).
.soco-dashboard__top-table :deep(.ui-table__table) {
  width: 100%;
}

.soco-dashboard__top-table :deep(td:nth-child(2)) {
  white-space: normal;
  overflow-wrap: anywhere;
}

@media print {
  .soco-dashboard__columns {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .soco-dashboard__tops {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .soco-dashboard__columns > *,
  .soco-dashboard__tops > * {
    break-inside: avoid;
  }
}
</style>
