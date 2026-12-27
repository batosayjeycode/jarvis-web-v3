<script setup lang="ts">
// Contribution Dashboard (legacy /sinclair/contribution-dashboard). Layout and composition only;
// rules live in ../model, state in ../composables. See ../README.md.
import { computed } from 'vue';
import { UiCard, UiEmptyState, UiErrorState, UiTabs, type TabItem } from '@/ui/primitives';
import ContributionFilters from '../components/ContributionFilters.vue';
import ContributionTable from '../components/ContributionTable.vue';
import { useContributionDashboard } from '../composables/useContributionDashboard';
import type { ContributionSection } from '../model/tabs';

const page = useContributionDashboard();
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
const sortModel = computed({
  get: () => page.sort.value,
  set: (v) => {
    page.sort.value = v;
  },
});
const isEmptyResult = computed(() => page.table.value !== null && page.table.value.columns.length === 0);
</script>

<template>
  <div class="contribution-page">
    <div class="contribution-page__head">
      <h1 class="contribution-page__title">Contribution Dashboard</h1>
      <RouterLink v-if="page.canConfigure.value && configLink" :to="configLink" class="jv-button jv-button--warning">
        Config Permission
      </RouterLink>
    </div>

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
              :exporting="page.exporting.value"
              @search="page.submit"
              @reset="page.reset"
              @export="page.exportCsv"
            />
            <hr class="contribution-page__rule" />

            <p v-if="search.status.value === 'success'" class="contribution-page__freshness">
              Results from {{ updatedAt }}
            </p>
            <p
              v-if="page.filtersChanged.value && !search.isLoading.value"
              class="contribution-page__changed"
              role="status"
            >
              Filters changed. These results are for your previous search; press Search to update them.
            </p>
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
  </div>
</template>

<style scoped lang="scss">
.contribution-page__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--jv-space-3);
}

.contribution-page__title {
  margin: 0;
  font-size: var(--jv-font-size-h4);
}

.contribution-page__panel {
  margin-top: var(--jv-space-3);
}

.contribution-page__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.contribution-page__freshness {
  margin: 0 0 var(--jv-space-2);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
  text-align: right;
}

.contribution-page__changed {
  margin: 0 0 var(--jv-space-2);
  padding: var(--jv-space-2) var(--jv-space-3);
  border-left: 3px solid var(--jv-color-action-info);
  background: var(--jv-color-bg-subtle);
  color: var(--jv-color-text);
  font-size: var(--jv-font-size-sm);
}
</style>
