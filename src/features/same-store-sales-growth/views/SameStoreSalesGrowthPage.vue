<script setup lang="ts">
// Same Store Sales Growth (legacy /sinclair/same-store-sales-growth, tab "SSSG Rule"). Layout and
// composition only; rules live in ../model, state in ../composables. See ../README.md.
import { computed } from 'vue';
import { DatasetChangedError } from '@/platform/data';
import {
  UiButton,
  UiCard,
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiLoadProgress,
  UiPagination,
  type DataColumn,
  type DataSort,
} from '@/ui/primitives';
import SssgFilters from '../components/SssgFilters.vue';
import SssgRefine from '../components/SssgRefine.vue';
import { MENU_NAME, useSameStoreSalesGrowth } from '../composables/useSameStoreSalesGrowth';
import { cellText, columns, type SssgRow } from '../model/rows';

const page = useSameStoreSalesGrowth();
const { search, table } = page;

const configLink = `/general-config/user-role-permission-menu?menu_name=${MENU_NAME}`;
const tableColumns = computed<DataColumn[]>(() => columns(page.years.value));
const fmt = (n: number): string => n.toLocaleString('en-US');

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
const loadedCount = computed(() => search.data.value?.total ?? 0);
// A page, sort, filter or export that needs more records loads them (ADR-015); its failure shows here.
const chunkError = computed(() => table.error.value);
const chunkErrorText = computed(() =>
  chunkError.value instanceof Error ? chunkError.value.message : 'Part of the results could not be loaded.',
);
const chunkErrorStatus = computed(() => {
  const error = chunkError.value as { response?: { status?: number } } | null;
  return error?.response?.status ?? null;
});
/** The server's data changed underneath: only a new Search gives consistent results. */
const retryChunk = (): void => {
  if (chunkError.value instanceof DatasetChangedError) void page.submit();
  else table.retry();
};

const appliedYears = computed(() => {
  const a = search.applied.value;
  return a ? `${a.filters.startYear}–${a.filters.endYear}` : '';
});

const filterModel = computed({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = v;
  },
});
const refineModel = computed({
  get: () => page.refine.value,
  set: (v) => {
    page.refine.value = v;
  },
});
const sortModel = computed<DataSort | null>({
  get: () => table.sort.value,
  set: (v) => {
    table.setSort(v);
  },
});
const pageModel = computed({
  get: () => table.page.value,
  set: (v: number) => {
    table.setPage(v);
  },
});
const pageSizeModel = computed({
  get: () => table.pageSize.value,
  set: (v: number) => {
    table.setPageSize(v);
  },
});
const text = (row: SssgRow, column: DataColumn): string => cellText(row, column.key);
</script>

<template>
  <div class="sssg-page">
    <div class="sssg-page__head">
      <h1 class="sssg-page__title">Same Store Sales Growth (SSSG)</h1>
      <RouterLink v-if="page.canConfigure.value" :to="configLink" class="jv-button jv-button--warning">
        Config Permission
      </RouterLink>
    </div>

    <p v-if="!page.canRead.value" class="sssg-page__none">You don't have access to the SSSG rules.</p>
    <UiCard v-else class="sssg-page__panel">
      <h2 class="sssg-page__section">SSSG Rule</h2>
      <SssgFilters
        v-model="filterModel"
        :errors="page.errors.value"
        :searching="search.isLoading.value"
        @search="page.submit"
        @reset="page.reset"
      />
      <hr class="sssg-page__rule" />

      <p v-if="page.filtersChanged.value && !search.isLoading.value" class="sssg-page__changed" role="status">
        Years changed. These results are for your previous search; press Search to update them.
      </p>

      <UiLoadProgress
        v-if="search.isLoading.value && search.progress.value"
        :loaded="search.progress.value.loaded"
        :total="search.progress.value.total"
        label="Loading SSSG rules"
        @cancel="search.clear"
      />
      <UiLoadProgress
        v-if="table.progress.value"
        :loaded="table.progress.value.loaded"
        :total="table.progress.value.total"
        label="Loading the remaining stores"
        @cancel="table.cancel"
      />

      <UiEmptyState
        v-if="search.status.value === 'idle'"
        variant="first-time"
        title="Choose a year range, then press Search"
        description="Lists each store's comp-store status for every year in the range."
      />
      <UiErrorState
        v-else-if="search.status.value === 'error'"
        :status="errorStatus"
        v-bind="errorText && !errorStatus ? { description: errorText } : {}"
        @retry="search.retry"
      />
      <UiEmptyState
        v-else-if="search.status.value === 'success' && loadedCount === 0"
        variant="no-match"
        title="No SSSG rules for these years"
        description="Try another year range."
        @clear-filters="page.reset"
      />
      <template v-else>
        <SssgRefine
          v-if="search.status.value === 'success'"
          v-model="refineModel"
          :years="page.years.value"
          :result-count="table.total.value"
        />
        <div class="sssg-page__bar">
          <p class="sssg-page__count" aria-live="polite">
            <template v-if="search.status.value === 'success'">
              <template v-if="page.refined.value">{{ fmt(table.total.value) }} of </template
              >{{ fmt(loadedCount) }} stores<template v-if="!table.complete.value">
                · {{ fmt(table.loadedRecords.value) }} loaded</template
              >
              · {{ appliedYears }} · results from {{ updatedAt }}
            </template>
          </p>
          <UiButton
            v-if="page.canExport.value && search.status.value === 'success'"
            variant="info"
            icon="download"
            size="sm"
            :loading="page.exporting.value"
            :disabled="table.total.value === 0"
            @click="page.exportCsv"
          >
            CSV
          </UiButton>
        </div>
        <UiErrorState
          v-if="chunkError"
          :status="chunkErrorStatus"
          v-bind="chunkErrorStatus ? {} : { description: chunkErrorText }"
          @retry="retryChunk"
        />
        <UiDataTable
          v-else
          v-model:sort="sortModel"
          :columns="tableColumns"
          :rows="table.visibleRows.value"
          :cell-text="text"
          :loading="search.isLoading.value || table.loading.value"
          caption="SSSG rules by store"
        >
          <template #empty>
            <UiEmptyState
              variant="no-match"
              title="No stores match these column filters"
              description="Change or clear the filters above."
              @clear-filters="page.clearRefine"
            />
          </template>
        </UiDataTable>
        <UiPagination
          v-if="table.total.value > 0"
          v-model:page="pageModel"
          v-model:page-size="pageSizeModel"
          :total="table.total.value"
          label="SSSG rules pages"
          :max-page-size="100"
          @notice="page.notify"
        />
      </template>
    </UiCard>
  </div>
</template>

<style scoped lang="scss">
.sssg-page__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--jv-space-3);
}

.sssg-page__title {
  margin: 0;
  font-size: var(--jv-font-size-h4);
}

.sssg-page__section {
  margin: 0 0 var(--jv-space-3);
  font-size: var(--jv-font-size-h5);
}

.sssg-page__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.sssg-page__changed {
  margin: 0 0 var(--jv-space-2);
  padding: var(--jv-space-2) var(--jv-space-3);
  border-left: 3px solid var(--jv-color-action-info);
  background: var(--jv-color-bg-subtle);
  color: var(--jv-color-text);
  font-size: var(--jv-font-size-sm);
}

.sssg-page__bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: space-between;
  margin: var(--jv-space-3) 0 var(--jv-space-2);
}

.sssg-page__count {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}
</style>
