<script setup lang="ts">
// SOCO Product (legacy /soco/product, tab "Product"). Layout and composition only; rules live in
// ../model, state in ../composables. See ../README.md.
import { computed } from 'vue';
import { DatasetChangedError } from '@/platform/data';
import {
  UiButton,
  UiButtonGroup,
  UiCard,
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiHighlight,
  UiLoadProgress,
  UiPagination,
  type DataColumn,
  type DataSort,
} from '@/ui/primitives';
import SocoProductFilters from '../components/SocoProductFilters.vue';
import { MENU_NAME, useSocoProduct } from '../composables/useSocoProduct';
import { cellText, columns, highlightTerms, type SocoRow } from '../model/rows';

const page = useSocoProduct();
const { search, table } = page;

const configLink = `/general-config/user-role-permission-menu?menu_name=${MENU_NAME}`;
const tableColumns = computed<DataColumn[]>(() => columns(page.frozen.value));
const appliedFilters = computed(() => search.applied.value?.filters ?? null);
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

const filterModel = computed({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = v;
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
const text = (row: SocoRow, column: DataColumn): string => cellText(row, column.key);
</script>

<template>
  <div class="soco-product">
    <div class="soco-product__head">
      <h1 class="soco-product__title">SOCO Product</h1>
      <RouterLink v-if="page.canConfigure.value" :to="configLink" class="jv-button jv-button--warning">
        Config Permission
      </RouterLink>
    </div>

    <p v-if="!page.canRead.value" class="soco-product__none">You don't have access to SOCO products.</p>
    <UiCard v-else>
      <SocoProductFilters
        v-model="filterModel"
        :active-in-options="page.activeInOptions.value"
        :searching="search.isLoading.value"
        :can-export="page.canExport.value"
        :exporting="page.exporting.value"
        :has-results="search.status.value === 'success' && loadedCount > 0"
        @search="page.submit"
        @reset="page.reset"
        @export="page.exportCsv"
      />
      <hr class="soco-product__rule" />

      <div class="soco-product__bar">
        <UiButtonGroup label="Pinned columns">
          <UiButton
            size="sm"
            :variant="page.frozen.value ? 'primary' : 'default'"
            :aria-pressed="page.frozen.value"
            @click="page.frozen.value = true"
          >
            Freeze
          </UiButton>
          <UiButton
            size="sm"
            :variant="page.frozen.value ? 'default' : 'primary'"
            :aria-pressed="!page.frozen.value"
            @click="page.frozen.value = false"
          >
            Unfreeze
          </UiButton>
        </UiButtonGroup>
        <p class="soco-product__count" aria-live="polite">
          <template v-if="search.status.value === 'success'">
            {{ fmt(loadedCount) }} products<template v-if="!table.complete.value">
              · {{ fmt(table.loadedRecords.value) }} loaded</template
            >
            · results from {{ updatedAt }}
          </template>
        </p>
      </div>

      <p v-if="page.filtersChanged.value && !search.isLoading.value" class="soco-product__changed" role="status">
        Filters changed. These results are for your previous search; press Search to update them.
      </p>

      <UiLoadProgress
        v-if="search.isLoading.value && search.progress.value"
        :loaded="search.progress.value.loaded"
        :total="search.progress.value.total"
        label="Loading products"
        @cancel="search.clear"
      />
      <UiLoadProgress
        v-if="table.progress.value"
        :loaded="table.progress.value.loaded"
        :total="table.progress.value.total"
        label="Loading the remaining products"
        @cancel="table.cancel"
      />

      <UiEmptyState
        v-if="search.status.value === 'idle'"
        variant="first-time"
        title="Choose your filters, then press Search"
        description="Lists each product with its channels, reviews and tag levels."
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
        title="No products match these filters"
        description="Try other keywords, or fewer channels in Active In."
        @clear-filters="page.reset"
      />
      <UiErrorState
        v-else-if="chunkError"
        :status="chunkErrorStatus"
        v-bind="chunkErrorStatus ? {} : { description: chunkErrorText }"
        @retry="retryChunk"
      />
      <template v-else>
        <UiDataTable
          v-model:sort="sortModel"
          class="soco-product__table"
          :columns="tableColumns"
          :rows="table.visibleRows.value"
          :cell-text="text"
          :loading="search.isLoading.value || table.loading.value"
          caption="SOCO products"
        >
          <template #cell="{ column, text: cell }">
            <UiHighlight :text="cell" :query="highlightTerms(column.key, appliedFilters)" />
          </template>
        </UiDataTable>
        <UiPagination
          v-if="table.total.value > 0"
          v-model:page="pageModel"
          v-model:page-size="pageSizeModel"
          :total="table.total.value"
          label="SOCO product pages"
          :max-page-size="100"
          @notice="page.notify"
        />
      </template>
    </UiCard>
  </div>
</template>

<style scoped lang="scss">
.soco-product__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--jv-space-3);
}

.soco-product__title {
  margin: 0;
  font-size: var(--jv-font-size-h4);
}

.soco-product__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.soco-product__bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2) var(--jv-space-4);
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--jv-space-2);
}

.soco-product__count {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.soco-product__changed {
  margin: 0 0 var(--jv-space-2);
  padding: var(--jv-space-2) var(--jv-space-3);
  border-left: 3px solid var(--jv-color-action-info);
  background: var(--jv-color-bg-subtle);
  color: var(--jv-color-text);
  font-size: var(--jv-font-size-sm);
}

// Pinned columns have fixed widths, so long values wrap inside them (legacy); the id stays on one line.
.soco-product__table :deep(.ui-table__cell--sticky:not(.ui-table__cell--sticky-first)) {
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
