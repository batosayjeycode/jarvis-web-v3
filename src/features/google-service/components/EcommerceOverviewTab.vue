<script setup lang="ts">
// Ecommerce Overview (legacy google-services/ecommerce-overview.vue): Generate draws the Internal Promotion
// Views chart and lists every internal promotion with Subtotal / Grand Total. See ../README.md.
import { computed } from 'vue';
import {
  UiButton,
  UiEmptyState,
  UiErrorState,
  UiSkeleton,
  type DataSort,
  UiResultBar,
  UiStaleNotice,
} from '@/ui/primitives';
import { UiChart } from '@/ui/chart';
import { formatPrice } from '@/platform/format/number';
import { useEcommerceOverview } from '../composables/useEcommerceOverview';
import { promotionViewsChart, PROMOTION_COLUMNS } from '../model/ecommerce';
import type { GaScope } from '../model/filters';
import GaReportTable from './GaReportTable.vue';
import GaScopeFields from './GaScopeFields.vue';
import GaSectionState from './GaSectionState.vue';
import { detailOf, statusOf } from './ga-error';

const page = useEcommerceOverview();
const { search, table } = page;

const scope = computed<GaScope>({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = v;
  },
});
const views = computed(() => search.data.value?.views);
const list = computed(() => search.data.value?.list);
const chart = computed(() => (views.value?.ok ? promotionViewsChart(views.value.value) : null));
const format = (v: number): string => formatPrice(v);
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
      description="Shows internal promotion views per day, and each promotion's views, clicks, CTR, items purchased and revenue."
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
        <h2 v-if="!chart" class="ga-section__title">Internal Promotion Views</h2>
        <UiSkeleton v-if="search.isLoading.value" height="320px" />
        <GaSectionState
          v-else
          :section="views"
          empty="No internal promotion was viewed in this period."
          @retry="search.retry"
        >
          <UiChart v-if="chart" :spec="chart" title="Internal Promotion Views" :format="format" />
        </GaSectionState>
      </section>
      <section class="ga-section">
        <h2 id="ga-promotion-list" class="ga-section__title">Internal Promotion List</h2>
        <UiSkeleton v-if="search.isLoading.value" height="320px" />
        <GaSectionState v-else :section="list" empty="No internal promotion in this period." @retry="search.retry">
          <GaReportTable
            :columns="PROMOTION_COLUMNS"
            :rows="table.visibleRows.value"
            :foot-rows="page.footRows.value"
            caption="Internal Promotion List"
            :sort="table.sort.value"
            :page="table.page.value"
            :page-size="table.pageSize.value"
            :total="table.total.value"
            :keyword="table.keyword.value"
            :row-count="table.rowCount.value"
            @update:keyword="table.setKeyword"
            @update:sort="(v: DataSort | null) => table.setSort(v)"
            @update:page="(v: number) => table.setPage(v)"
            @update:page-size="(v: number) => table.setPageSize(v)"
            @notice="page.notify"
          />
        </GaSectionState>
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./ga-tab.scss"></style>
