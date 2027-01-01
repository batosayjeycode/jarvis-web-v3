<script setup lang="ts">
// B2C Product Wishlist (legacy /b2c-sociolla/product-wishlist). Layout and composition only; rules live in
// ../model, state in ../composables. See ../README.md.
import { computed, ref } from 'vue';
import { ExportDialog } from '@/app/export';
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
  UiPageHeader,
  UiIcon,
  UiResultBar,
  UiStaleNotice,
  UiTableSearch,
} from '@/ui/primitives';
import ProductWishlistFilters from '../components/ProductWishlistFilters.vue';
import { MENU_NAME, useProductWishlist } from '../composables/useProductWishlist';
import { cellText, columns, highlightTerms, type WishlistRow } from '../model/rows';

const page = useProductWishlist();
const exportOpen = ref(false);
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
/** The form differs from the searched filters: the results shown are for the previous search. */
const stale = computed(() => page.filtersChanged.value && !search.isLoading.value);
const resultsAt = computed(() => (search.status.value === 'success' ? search.updatedAt.value : null));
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
  <div class="product-wishlist jv-page">
    <UiPageHeader title="Product Wishlist" description="How often each product variant was wishlisted.">
      <template v-if="page.canConfigure.value" #actions>
        <RouterLink :to="configLink" class="jv-button">
          <UiIcon name="cogs" :size="16" />
          Config Permission
        </RouterLink>
      </template>
    </UiPageHeader>

    <p v-if="!page.canRead.value" class="product-wishlist__none">You don't have access to product wishlists.</p>
    <UiCard v-else>
      <ProductWishlistFilters
        v-model="filterModel"
        :time-zone="page.timeZone.value"
        :searching="search.isLoading.value"
        :can-export="page.canExport.value"
        :has-results="search.status.value === 'success' && totalCount > 0"
        @search="page.submit"
        @reset="page.reset"
        @export="exportOpen = true"
      />
      <hr class="product-wishlist__rule" />

      <UiResultBar :updated-at="resultsAt" :stale="stale">
        <p class="product-wishlist__count" aria-live="polite">
          <template v-if="search.status.value === 'success'">
            {{ fmt(totalCount) }} products<template v-if="!table.complete.value">
              · {{ fmt(table.loadedRecords.value) }} loaded</template
            >
          </template>
        </p>
      </UiResultBar>
      <UiStaleNotice v-if="stale" />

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
          :highlight="table.keyword.value"
          :columns="tableColumns"
          :rows="table.visibleRows.value"
          :cell-text="text"
          :loading="search.isLoading.value || table.loading.value"
          caption="Wishlisted products"
        >
          <template #toolbar>
            <UiTableSearch
              :model-value="table.keyword.value"
              :matching="table.total.value"
              :total="table.rowCount.value"
              label="Search wishlist"
              :disabled="!table.complete.value"
              hint="Search works once every row is loaded."
              @update:model-value="table.setKeyword"
            />
          </template>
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
    <ExportDialog v-model:open="exportOpen" :plan="page.exportPlan.value" />
  </div>
</template>

<style scoped lang="scss">
.product-wishlist__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.product-wishlist__count {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}
</style>
