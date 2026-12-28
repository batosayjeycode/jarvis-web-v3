<script setup lang="ts">
// Contribution Dashboard (legacy /sinclair/contribution-dashboard). Layout and composition only;
// rules live in ../model, state in ../composables. See ../README.md.
import { computed, ref } from 'vue';
import { ExportDialog } from '@/app/export';
import {
  UiCard,
  UiEmptyState,
  UiErrorState,
  UiTabs,
  type TabItem,
  UiPageHeader,
  UiIcon,
  UiResultBar,
  UiStaleNotice,
} from '@/ui/primitives';
import ContributionFilters from '../components/ContributionFilters.vue';
import ContributionTable from '../components/ContributionTable.vue';
import { useContributionDashboard } from '../composables/useContributionDashboard';
import type { ContributionSection } from '../model/tabs';

const page = useContributionDashboard();
const exportOpen = ref(false);
const { search } = page;

const tabItems = computed<TabItem[]>(() => page.tabs.value.map((t) => ({ value: t.section, label: t.label })));
const activeSection = computed<string>({
  get: () => page.tab.value?.section ?? '',
  set: (section) => {
    void page.changeTab(section as ContributionSection);
  },
});
const configLink = computed(() =>
  page.tab.value ? `/general-config/user-role-permission-menu?menu_name=${page.tab.value.menuName}` : '',
);
const errorStatus = computed(() => {
  const error = search.error.value as { response?: { status?: number } } | null;
  return error?.response?.status ?? null;
});
const errorText = computed(() => (search.error.value instanceof Error ? search.error.value.message : undefined));
/** The form differs from the searched filters: the results shown are for the previous search. */
const stale = computed(() => page.filtersChanged.value && !search.isLoading.value);
const resultsAt = computed(() => (search.status.value === 'success' ? search.updatedAt.value : null));
const filterModel = computed({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = v;
  },
});
const sortModel = computed({
  get: () => page.sort.value,
  set: (v) => {
    page.sort.value = v;
  },
});
const isEmptyResult = computed(() => page.table.value !== null && page.table.value.columns.length === 0);
</script>

<template>
  <div class="contribution-page jv-page">
    <UiPageHeader title="Contribution Dashboard" description="Each store's share of the top-selling items.">
      <template v-if="page.canConfigure.value && configLink" #actions>
        <RouterLink :to="configLink" class="jv-button">
          <UiIcon name="cogs" :size="16" />
          Config Permission
        </RouterLink>
      </template>
    </UiPageHeader>

    <p v-if="!page.tab.value" class="contribution-page__none">
      You don't have access to any Contribution Dashboard tab.
    </p>
    <template v-else>
      <UiTabs v-model="activeSection" :tabs="tabItems" label="Contribution dashboards">
        <template v-for="item in tabItems" :key="item.value" #[item.value]>
          <UiCard class="contribution-page__panel">
            <ContributionFilters
              v-if="filterModel"
              v-model="filterModel"
              :tab="page.tab.value"
              :time-zone="page.timeZone.value"
              :stores="page.stores.data.value ?? []"
              :stores-loading="page.stores.isLoading.value"
              :brands="page.brands.data.value ?? []"
              :brands-loading="page.brands.isLoading.value"
              :searching="search.isLoading.value"
              :can-export="page.canExport.value"
              @search="page.submit"
              @reset="page.reset"
              @export="exportOpen = true"
            />
            <hr class="contribution-page__rule" />

            <UiResultBar :updated-at="resultsAt" :stale="stale" />
            <UiStaleNotice v-if="stale" />
            <UiEmptyState
              v-if="search.status.value === 'idle'"
              variant="first-time"
              title="Choose your filters, then press Search"
              :description="`Shows each store's share of the top ${page.tab.value.label.toLowerCase()} items.`"
            />
            <UiErrorState
              v-else-if="search.status.value === 'error'"
              :status="errorStatus"
              v-bind="errorText && !errorStatus ? { description: errorText } : {}"
              @retry="search.retry"
            />
            <UiEmptyState
              v-else-if="isEmptyResult"
              variant="no-match"
              title="No contribution data for these filters"
              description="Try a longer period or fewer stores."
              @clear-filters="page.reset"
            />
            <ContributionTable
              v-else
              v-model:sort="sortModel"
              :columns="page.table.value?.columns ?? []"
              :rows="page.rows.value"
              :loading="search.isLoading.value"
              :caption="`${page.tab.value.label} contribution by store`"
            />
          </UiCard>
        </template>
      </UiTabs>
    </template>
    <ExportDialog v-model:open="exportOpen" :plan="page.exportPlan.value" />
  </div>
</template>

<style scoped lang="scss">
.contribution-page__panel {
  margin-top: var(--jv-space-3);
}

.contribution-page__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}
</style>
