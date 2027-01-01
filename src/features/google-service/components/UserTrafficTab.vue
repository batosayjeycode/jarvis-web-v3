<script setup lang="ts">
// User Traffic (legacy google-services/influencer-performance.vue). Search loads every row; the table pages,
// sorts and totals locally. See ../README.md.
import { computed, ref } from 'vue';
import { ExportDialog } from '@/app/export';
import {
  UiButton,
  UiEmptyState,
  UiErrorState,
  UiFormField,
  UiInput,
  UiSkeleton,
  type DataSort,
  UiResultBar,
  UiStaleNotice,
} from '@/ui/primitives';
import { useUserTraffic } from '../composables/useUserTraffic';
import type { GaScope } from '../model/filters';
import { TRAFFIC_COLUMNS } from '../model/user-traffic';
import GaReportTable from './GaReportTable.vue';
import GaScopeFields from './GaScopeFields.vue';
import { detailOf, statusOf } from './ga-error';

const page = useUserTraffic();
const { search, table } = page;
const exportOpen = ref(false);

const scope = computed<GaScope>({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = { ...page.filters.value, ...v };
  },
});
const source = computed({
  get: () => page.filters.value.source,
  set: (v: string) => {
    page.filters.value = { ...page.filters.value, source: v };
  },
});
const campaign = computed({
  get: () => page.filters.value.campaign,
  set: (v: string) => {
    page.filters.value = { ...page.filters.value, campaign: v };
  },
});
const hasRows = computed(() => (search.data.value?.length ?? 0) > 0);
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
        <UiFormField label="Find Source / Medium">
          <UiInput v-model="source" />
        </UiFormField>
        <UiFormField label="Find Campaign">
          <UiInput v-model="campaign" />
        </UiFormField>
      </div>
      <div class="ga-form__actions">
        <UiButton type="submit" variant="primary" icon="search" :loading="search.isLoading.value">Search</UiButton>
        <UiButton type="button" icon="refresh" @click="page.reset">Reset</UiButton>
        <UiButton
          v-if="page.canExport.value"
          type="button"
          variant="info"
          icon="download"
          :disabled="!page.exportPlan.value"
          @click="exportOpen = true"
        >
          Export
        </UiButton>
      </div>
    </form>
    <hr class="ga-rule" />

    <UiResultBar :updated-at="resultsAt" :stale="stale" />
    <UiStaleNotice v-if="stale" />

    <UiEmptyState
      v-if="search.status.value === 'idle'"
      variant="first-time"
      title="Choose a period and property, then press Search"
      description="Shows unique users, new users, orders and order value per source / medium and campaign."
    />
    <UiSkeleton v-else-if="search.isLoading.value" height="360px" />
    <UiErrorState
      v-else-if="search.status.value === 'error'"
      :status="statusOf(search.error.value)"
      v-bind="detailOf(search.error.value)"
      @retry="search.retry"
    />
    <UiEmptyState
      v-else-if="!hasRows"
      variant="no-match"
      title="No data"
      description="No traffic matches these filters. Try another period, property or keyword."
      @clear-filters="page.reset"
    />
    <GaReportTable
      v-else
      :columns="TRAFFIC_COLUMNS"
      :rows="table.visibleRows.value"
      :foot-rows="page.footRows.value"
      caption="User Traffic"
      :sort="table.sort.value"
      :page="table.page.value"
      :page-size="table.pageSize.value"
      :total="table.total.value"
      :keyword="table.keyword.value"
      :row-count="table.rowCount.value"
      :marks="page.marks.value"
      @update:keyword="table.setKeyword"
      @update:sort="(v: DataSort | null) => table.setSort(v)"
      @update:page="(v: number) => table.setPage(v)"
      @update:page-size="(v: number) => table.setPageSize(v)"
      @notice="page.notify"
    />
    <ExportDialog v-model:open="exportOpen" :plan="page.exportPlan.value" />
  </div>
</template>

<style scoped lang="scss" src="./ga-tab.scss"></style>
