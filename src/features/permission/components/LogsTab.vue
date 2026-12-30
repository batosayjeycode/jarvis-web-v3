<script setup lang="ts">
// User Logs tab (legacy permission.vue `section=user-logs`): the logs matching the filters, loaded in chunks.
import { computed, ref } from 'vue';
import { ExportDialog } from '@/app/export';
import { DatasetChangedError } from '@/platform/data';
import {
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiPagination,
  UiResultBar,
  UiStaleNotice,
  type DataColumn,
  type DataSort,
} from '@/ui/primitives';
import { useLogsTab } from '../composables/useLogsTab';
import { hasFile, LOG_COLUMNS, LOG_FILTERS, logCellText, linksUrl, payloadOf, type LogRow } from '../model/logs';
import TabFiltersForm from './TabFiltersForm.vue';

const tab = useLogsTab();
const { logs, table } = tab;
const exportOpen = ref(false);
const PRIMARY = ['created_at', 'user_name', 'action'];

// A column sorts only when it costs at most one request (ADR-015): every data column sorts on the server.
const columns = computed<DataColumn[]>(() =>
  LOG_COLUMNS.map((c) => (c.sortable && !table.canSort(c.key) ? { ...c, sortable: false } : c)),
);
const fmt = (n: number): string => n.toLocaleString('en-US');
const statusOf = (error: unknown): number | null =>
  (error as { response?: { status?: number } } | null)?.response?.status ?? null;
const errorStatus = computed(() => statusOf(logs.error.value));
const errorText = computed(() => (logs.error.value instanceof Error ? logs.error.value.message : undefined));
const stale = computed(() => tab.filtersChanged.value && !logs.isLoading.value);
const resultsAt = computed(() => (logs.status.value === 'success' ? logs.updatedAt.value : null));
const totalCount = computed(() => logs.data.value?.total ?? 0);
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
const text = (row: LogRow, column: DataColumn): string => logCellText(row, column.key, tab.timeZone.value);
</script>

<template>
  <div class="logs-tab">
    <TabFiltersForm
      v-model="valuesModel"
      :fields="LOG_FILTERS"
      :primary="PRIMARY"
      :searching="logs.isLoading.value"
      :can-export="tab.canExport.value"
      :has-results="logs.status.value === 'success' && totalCount > 0"
      id-prefix="logs"
      :time-zone="tab.timeZone.value"
      @search="tab.submit"
      @reset="tab.reset"
      @export="exportOpen = true"
    />
    <hr class="logs-tab__rule" />

    <UiResultBar :updated-at="resultsAt" :stale="stale">
      <p class="logs-tab__count" aria-live="polite">
        <template v-if="logs.status.value === 'success'">
          {{ fmt(totalCount) }} logs<template v-if="!table.complete.value">
            · {{ fmt(table.loadedRecords.value) }} loaded</template
          >
        </template>
      </p>
    </UiResultBar>
    <UiStaleNotice v-if="stale" />

    <UiEmptyState
      v-if="logs.status.value === 'idle'"
      variant="first-time"
      title="Choose a period, then press Search"
      description="Lists what users opened and downloaded in the period, newest first, with a summary below."
    />
    <UiErrorState
      v-else-if="logs.status.value === 'error'"
      :status="errorStatus"
      v-bind="errorText && !errorStatus ? { description: errorText } : {}"
      @retry="logs.retry"
    />
    <UiEmptyState
      v-else-if="logs.status.value === 'success' && totalCount === 0"
      variant="no-match"
      title="No logs match"
      description="Try a longer period or fewer filters."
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
        :columns="columns"
        :rows="table.visibleRows.value"
        :cell-text="text"
        :loading="logs.isLoading.value || table.loading.value"
        caption="User logs"
      >
        <template #cell="{ row, column, text: cell }">
          <a
            v-if="column.key === 'url' && linksUrl(row) && row.url"
            :href="row.url"
            target="_blank"
            rel="noopener noreferrer"
            class="logs-tab__url"
            >{{ cell }}</a
          >
          <span v-else-if="column.key === 'url'" class="logs-tab__url">{{ cell }}</span>
          <dl v-else-if="column.key === 'payload' && payloadOf(row.url).length" class="logs-tab__payload">
            <div v-for="([key, value], i) in payloadOf(row.url)" :key="i" class="logs-tab__pair">
              <dt>{{ key }}</dt>
              <dd>{{ value }}</dd>
            </div>
          </dl>
          <a
            v-else-if="column.key === 'filesize' && hasFile(row)"
            :href="row.fileurl"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="`Download the ${cell} KB file`"
            >{{ cell }}</a
          >
          <template v-else>{{ cell }}</template>
        </template>
      </UiDataTable>
      <UiPagination
        v-if="table.total.value > 0"
        v-model:page="pageModel"
        v-model:page-size="pageSizeModel"
        :total="table.total.value"
        label="User log pages"
        :max-page-size="100"
        @notice="tab.notify"
      />
      <p class="logs-tab__note">
        Download links open files kept on the file server for about 6 months; an older link shows Not Found.
      </p>
    </template>

    <ExportDialog v-model:open="exportOpen" :plan="tab.exportPlan.value" />
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.logs-tab__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.logs-tab__count,
.logs-tab__note {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.logs-tab__note {
  margin-top: var(--jv-space-2);
}

.logs-tab__url {
  overflow-wrap: anywhere;
}

.logs-tab__payload {
  display: grid;
  gap: 2px;
  margin: 0;
  font-size: var(--jv-font-size-sm);
}

.logs-tab__pair {
  display: grid;
  grid-template-columns: minmax(0, auto) minmax(0, 1fr);
  gap: var(--jv-space-2);

  dt {
    color: var(--jv-color-text-muted);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
}
</style>
