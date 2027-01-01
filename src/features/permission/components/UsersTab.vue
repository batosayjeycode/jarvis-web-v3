<script setup lang="ts">
// User tab (legacy permission.vue, no `section`): the users matching the filters, loaded in chunks.
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ExportDialog } from '@/app/export';
import { DatasetChangedError } from '@/platform/data';
import {
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiIcon,
  UiLoadProgress,
  UiPagination,
  UiResultBar,
  UiStaleNotice,
  UiStatus,
  type DataColumn,
  type DataSort,
  UiTableSearch,
} from '@/ui/primitives';
import { useUsersTab } from '../composables/useUsersTab';
import { USER_COLUMNS, USER_FILTERS, userCellText, type UserRow } from '../model/rows';
import TabFiltersForm from './TabFiltersForm.vue';

const tab = useUsersTab();
const { search, table } = tab;
const exportOpen = ref(false);
const PRIMARY = ['user_name', 'user_email', 'role_name', 'is_active'];

// A column sorts only when it costs at most one request (ADR-015): every column here sorts on the server.
const columns = computed<DataColumn[]>(() =>
  USER_COLUMNS.filter((c) => tab.canEdit.value || c.key !== 'action').map((c) =>
    c.sortable && !table.canSort(c.key) ? { ...c, sortable: false } : c,
  ),
);
const fmt = (n: number): string => n.toLocaleString('en-US');
const statusOf = (error: unknown): number | null =>
  (error as { response?: { status?: number } } | null)?.response?.status ?? null;
const errorStatus = computed(() => statusOf(search.error.value));
const errorText = computed(() => (search.error.value instanceof Error ? search.error.value.message : undefined));
const stale = computed(() => tab.filtersChanged.value && !search.isLoading.value);
const resultsAt = computed(() => (search.status.value === 'success' ? search.updatedAt.value : null));
const totalCount = computed(() => search.data.value?.total ?? 0);
const chunkError = computed(() => table.error.value);
const chunkErrorStatus = computed(() => statusOf(chunkError.value));
const chunkErrorText = computed(() =>
  chunkError.value instanceof Error ? chunkError.value.message : 'Part of the results could not be loaded.',
);
const retryChunk = (): void => {
  if (chunkError.value instanceof DatasetChangedError) void tab.submit();
  else table.retry();
};

const valuesModel = computed({
  get: () => tab.values.value,
  set: (v) => {
    tab.values.value = v;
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
const text = (row: UserRow, column: DataColumn): string => userCellText(row, column.key, tab.timeZone.value);
const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || '?';
const failed = ref<ReadonlySet<string>>(new Set());
const onImageError = (id: string): void => {
  failed.value = new Set([...failed.value, id]);
};
</script>

<template>
  <div class="users-tab">
    <TabFiltersForm
      v-model="valuesModel"
      :fields="USER_FILTERS"
      :primary="PRIMARY"
      :searching="search.isLoading.value"
      :can-export="tab.canExport.value"
      :has-results="search.status.value === 'success' && totalCount > 0"
      id-prefix="users"
      :time-zone="tab.timeZone.value"
      @search="tab.submit"
      @reset="tab.reset"
      @export="exportOpen = true"
    />
    <hr class="users-tab__rule" />

    <UiResultBar :updated-at="resultsAt" :stale="stale">
      <p class="users-tab__count" aria-live="polite">
        <template v-if="search.status.value === 'success'">
          {{ fmt(totalCount) }} users<template v-if="!table.complete.value">
            · {{ fmt(table.loadedRecords.value) }} loaded</template
          >
        </template>
      </p>
    </UiResultBar>
    <UiStaleNotice v-if="stale" />

    <UiLoadProgress
      v-if="table.progress.value"
      :loaded="table.progress.value.loaded"
      :total="table.progress.value.total"
      label="Loading the remaining users"
      @cancel="table.cancel"
    />

    <UiEmptyState
      v-if="search.status.value === 'idle'"
      variant="first-time"
      title="Press Search to see the users"
      description="Leave the filters empty to list every user, or narrow them down first."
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
      title="No users match"
      description="Try fewer filters."
      @clear-filters="tab.reset"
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
        :columns="columns"
        :rows="table.visibleRows.value"
        :cell-text="text"
        :loading="search.isLoading.value || table.loading.value"
        caption="Users"
      >
        <template #toolbar>
          <UiTableSearch
            :model-value="table.keyword.value"
            :matching="table.total.value"
            :total="table.rowCount.value"
            label="Search users"
            :disabled="!table.complete.value"
            hint="Search works once every row is loaded."
            @update:model-value="table.setKeyword"
          />
        </template>
        <template #cell="{ row, column, text: cell }">
          <template v-if="column.key === 'picture'">
            <img
              v-if="row.picture && !failed.has(row.id)"
              :src="row.picture"
              alt=""
              width="32"
              height="32"
              loading="lazy"
              class="users-tab__avatar"
              @error="onImageError(row.id)"
            />
            <span v-else class="users-tab__avatar users-tab__avatar--initials" aria-hidden="true">{{
              initials(row.user_name)
            }}</span>
          </template>
          <UiStatus
            v-else-if="(column.key === 'is_active' || column.key === 'is_monitored') && cell"
            :tone="cell === 'Active' ? 'success' : 'neutral'"
            :label="cell"
          />
          <RouterLink
            v-else-if="column.key === 'action'"
            :to="{ path: '/general-config/user/update', query: { id: row.id } }"
            class="jv-button jv-button--sm"
            :aria-label="`Edit ${row.user_name || row.user_email}`"
          >
            <UiIcon name="edit" :size="14" />
            Edit
          </RouterLink>
          <template v-else>{{ cell }}</template>
        </template>
      </UiDataTable>
      <UiPagination
        v-if="table.total.value > 0"
        v-model:page="pageModel"
        v-model:page-size="pageSizeModel"
        :total="table.total.value"
        label="User pages"
        :max-page-size="100"
        @notice="tab.notify"
      />
    </template>
    <ExportDialog v-model:open="exportOpen" :plan="tab.exportPlan.value" />
  </div>
</template>

<style scoped lang="scss">
.users-tab__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.users-tab__count {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.users-tab__avatar {
  display: inline-grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
  vertical-align: middle;

  &--initials {
    background: var(--jv-color-bg-muted);
    color: var(--jv-color-text-muted);
    font-size: var(--jv-font-size-sm);
    font-weight: var(--jv-font-weight-heading);
  }
}
</style>
