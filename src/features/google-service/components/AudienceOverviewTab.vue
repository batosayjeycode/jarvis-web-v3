<script setup lang="ts">
// Audience Overview (legacy google-services/audience-overview.vue): the Visitors - PageViews chart and four
// tables, two per row on wide screens. See ../README.md.
import { computed } from 'vue';
import { DatasetChangedError } from '@/platform/data';
import {
  UiButton,
  UiEmptyState,
  UiErrorState,
  UiLoadProgress,
  UiSkeleton,
  type DataSort,
  UiResultBar,
  UiStaleNotice,
} from '@/ui/primitives';
import { UiChart } from '@/ui/chart';
import { formatPrice } from '@/platform/format/number';
import { useAudienceOverview } from '../composables/useAudienceOverview';
import { MOST_VISITED_TABLE, visitorsChart } from '../model/audience';
import type { GaScope } from '../model/filters';
import GaReportTable from './GaReportTable.vue';
import GaScopeFields from './GaScopeFields.vue';
import GaSectionState from './GaSectionState.vue';
import { detailOf, statusOf } from './ga-error';

const page = useAudienceOverview();
const { search, mostVisited } = page;

const scope = computed<GaScope>({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = v;
  },
});
const views = computed(() => search.data.value?.views);
const chart = computed(() => (views.value?.ok ? visitorsChart(views.value.value) : null));
const format = (v: number): string => formatPrice(v);

// Most Visited Pages: Search's own outcome, then a later chunk's failure.
const mostVisitedSection = computed(() => {
  const s = search.data.value?.mostVisited;
  if (!s) return undefined;
  return s.ok ? { ok: true as const, value: s.value.total > 0 ? [s.value] : [] } : s;
});
const chunkError = computed(() => mostVisited.error.value);
const retryChunk = (): void => {
  if (chunkError.value instanceof DatasetChangedError) void page.submit();
  else mostVisited.retry();
};
/** The form differs from the searched filters: the results shown are for the previous search. */
const stale = computed(() => page.filtersChanged.value && !search.isLoading.value);
const resultsAt = computed(() => (search.status.value === 'success' ? search.updatedAt.value : null));
</script>

<template>
  <div class="ga-tab">
    <form class="ga-form" @submit.prevent="page.submit">
      <div class="ga-form__grid">
        <GaScopeFields
          v-model="scope"
          :time-zone="page.timeZone.value"
          :properties="page.properties.data.value ?? []"
          :properties-loading="page.properties.isLoading.value"
        />
      </div>
      <div class="ga-form__actions">
        <UiButton type="submit" variant="primary" icon="search" :loading="search.isLoading.value">Generate</UiButton>
        <UiButton type="button" icon="refresh" @click="page.reset">Reset</UiButton>
      </div>
    </form>
    <hr class="ga-rule" />

    <UiResultBar :updated-at="resultsAt" :stale="stale" />
    <UiStaleNotice v-if="stale" action="Generate" />

    <UiEmptyState
      v-if="search.status.value === 'idle'"
      variant="first-time"
      title="Choose a period and property, then press Generate"
      description="Shows visitors and page views per day, the most visited pages, and the browsers, operating systems and mobile devices used."
    />
    <UiErrorState
      v-else-if="search.status.value === 'error'"
      :status="statusOf(search.error.value)"
      v-bind="detailOf(search.error.value)"
      @retry="search.retry"
    />
    <template v-else>
      <section class="ga-section">
        <!-- Once drawn, the chart's own caption names it; the heading stands in until then. -->
        <h2 v-if="!chart" class="ga-section__title">Visitors - PageViews</h2>
        <UiSkeleton v-if="search.isLoading.value" height="320px" />
        <GaSectionState v-else :section="views" empty="No visits were recorded in this period." @retry="search.retry">
          <UiChart v-if="chart" :spec="chart" title="Visitors - PageViews" :format="format" />
        </GaSectionState>
      </section>

      <div class="ga-section ga-grid">
        <section>
          <h2 id="ga-most-visited" class="ga-section__title">Most Visited Pages</h2>
          <UiSkeleton v-if="search.isLoading.value" height="320px" />
          <GaSectionState
            v-else
            :section="mostVisitedSection"
            empty="No page was visited in this period."
            @retry="search.retry"
          >
            <UiLoadProgress
              v-if="mostVisited.progress.value"
              :loaded="mostVisited.progress.value.loaded"
              :total="mostVisited.progress.value.total"
              label="Loading the remaining pages"
              @cancel="mostVisited.cancel"
            />
            <UiErrorState
              v-if="chunkError"
              :status="statusOf(chunkError)"
              v-bind="detailOf(chunkError)"
              @retry="retryChunk"
            />
            <GaReportTable
              v-else
              :columns="MOST_VISITED_TABLE"
              :rows="mostVisited.visibleRows.value"
              caption="Most Visited Pages"
              :sort="mostVisited.sort.value"
              :page="mostVisited.page.value"
              :page-size="mostVisited.pageSize.value"
              :total="mostVisited.total.value"
              :keyword="mostVisited.keyword.value"
              :row-count="mostVisited.rowCount.value"
              :search-hint="mostVisited.complete.value ? '' : 'Search works once every row is loaded.'"
              :loading="mostVisited.loading.value"
              wrap
              @update:keyword="mostVisited.setKeyword"
              @update:sort="(v: DataSort | null) => mostVisited.setSort(v)"
              @update:page="(v: number) => mostVisited.setPage(v)"
              @update:page-size="(v: number) => mostVisited.setPageSize(v)"
              @notice="page.notify"
            />
          </GaSectionState>
        </section>

        <section v-for="t in page.tables" :key="t.report.key">
          <h2 :id="`ga-${t.report.key}`" class="ga-section__title">{{ t.report.title }}</h2>
          <UiSkeleton v-if="search.isLoading.value" height="320px" />
          <GaSectionState
            v-else
            :section="t.section.value"
            empty="Nothing was recorded in this period."
            @retry="search.retry"
          >
            <GaReportTable
              :columns="t.columns"
              :rows="t.table.visibleRows.value"
              :caption="t.report.title"
              :sort="t.table.sort.value"
              :page="t.table.page.value"
              :page-size="t.table.pageSize.value"
              :total="t.table.total.value"
              :keyword="t.table.keyword.value"
              :row-count="t.table.rowCount.value"
              wrap
              @update:keyword="t.table.setKeyword"
              @update:sort="(v: DataSort | null) => t.table.setSort(v)"
              @update:page="(v: number) => t.table.setPage(v)"
              @update:page-size="(v: number) => t.table.setPageSize(v)"
              @notice="page.notify"
            />
          </GaSectionState>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./ga-tab.scss"></style>
