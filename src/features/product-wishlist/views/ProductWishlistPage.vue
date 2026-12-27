<script setup lang="ts">
// B2C Product Wishlist (legacy /b2c-sociolla/product-wishlist). Layout and composition only; rules live in
// ../model, state in ../composables. See ../README.md.
import { computed } from 'vue';
import { DatasetChangedError } from '@/platform/data';
import {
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
import ProductWishlistFilters from '../components/ProductWishlistFilters.vue';
import { MENU_NAME, useProductWishlist } from '../composables/useProductWishlist';
import { cellText, columns, highlightTerms, type WishlistRow } from '../model/rows';

const page = useProductWishlist();
const { search, table } = page;

const configLink = `/general-config/user-role-permission-menu?menu_name=${MENU_NAME}`;
const tableColumns = columns();
// Marks the keyword of the search the results belong to, not the form's current value.
const marked = computed(() => highlightTerms(search.applied.value?.filters ?? null));
const fmt = (n: number): string => n.toLocaleString('en-US');

const statusOf = (error: unknown): number | null =>
  (error as { response?: { status?: number } } | null)?.response?.status ?? null;
const errorStatus = computed(() => statusOf(search.error.value));
const errorText = computed(() => (search.error.value instanceof Error ? search.error.value.message : undefined));
const updatedAt = computed(() =>
  search.updatedAt.value
    ? new Date(search.updatedAt.value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '',
);
const totalCount = computed(() => search.data.value?.total ?? 0);
// A page, sort or export that needs more records loads them (ADR-015); its failure shows here.
const chunkError = computed(() => table.error.value);
const chunkErrorStatus = computed(() => statusOf(chunkError.value));
const chunkErrorText = computed(() =>
  chunkError.value instanceof Error ? chunkError.value.message : 'Part of the results could not be loaded.',
);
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
const text = (row: WishlistRow, column: DataColumn): string => cellText(row, column.key);
</script>

<template>
  <div class="product-wishlist">
    <div class="product-wishlist__head">
      <h1 class="product-wishlist__title">Product Wishlist</h1>
      <RouterLink v-if="page.canConfigure.value" :to="configLink" class="jv-button jv-button--warning">
        Config Permission
      </RouterLink>
    </div>

    <p v-if="!page.canRead.value" class="product-wishlist__none">You don't have access to product wishlists.</p>
    <UiCard v-else>
      <ProductWishlistFilters
        v-model="filterModel"
        :time-zone="page.timeZone.value"
        :searching="search.isLoading.value"
        :can-export="page.canExport.value"
        :exporting="page.exporting.value"
        :has-results="search.status.value === 'success' && totalCount > 0"
        @search="page.submit"
        @reset="page.reset"
        @export="page.exportCsv"
      />
      <hr class="product-wishlist__rule" />

      <p class="product-wishlist__count" aria-live="polite">
        <template v-if="search.status.value === 'success'">
          {{ fmt(totalCount) }} products<template v-if="!table.complete.value">
            · {{ fmt(table.loadedRecords.value) }} loaded</template
          >
          · results from {{ updatedAt }}
        </template>
      </p>

      <p v-if="page.filtersChanged.value && !search.isLoading.value" class="product-wishlist__changed" role="status">
        Filters changed. These results are for your previous search; press Search to update them.
      </p>

      <UiLoadProgress
        v-if="search.isLoading.value && search.progress.value"
        :loaded="search.progress.value.loaded"
        :total="search.progress.value.total"
        label="Loading wishlisted products"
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
        title="Choose a period, then press Search"
        description="Lists each product variant with how many times it was wishlisted in the period."
      />
      <UiErrorState
        v-else-if="search.status.value === 'error'"
        :status="errorStatus"
        v-bind="errorText && !errorStatus ? { description: errorText } : {}"
        @retry="search.retry"
      />
      <UiEmptyState
        v-else-if="search.status.value === 'success' && totalCount === 0"
        variant="no-match"
        title="No wishlisted products match"
        description="Try a longer period or another keyword."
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
          :columns="tableColumns"
          :rows="table.visibleRows.value"
          :cell-text="text"
          :loading="search.isLoading.value || table.loading.value"
          caption="Wishlisted products"
        >
          <template #cell="{ text: cell }">
            <UiHighlight :text="cell" :query="marked" />
          </template>
        </UiDataTable>
        <UiPagination
          v-if="table.total.value > 0"
          v-model:page="pageModel"
          v-model:page-size="pageSizeModel"
          :total="table.total.value"
          label="Product wishlist pages"
          :max-page-size="100"
          @notice="page.notify"
        />
      </template>
    </UiCard>
  </div>
</template>

<style scoped lang="scss">
.product-wishlist__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--jv-space-3);
}

.product-wishlist__title {
  margin: 0;
  font-size: var(--jv-font-size-h4);
}

.product-wishlist__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.product-wishlist__count {
  min-height: 1.5em;
  margin: 0 0 var(--jv-space-2);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.product-wishlist__changed {
  margin: 0 0 var(--jv-space-2);
  padding: var(--jv-space-2) var(--jv-space-3);
  border-left: 3px solid var(--jv-color-action-info);
  background: var(--jv-color-bg-subtle);
  color: var(--jv-color-text);
  font-size: var(--jv-font-size-sm);
}
</style>
