<script setup lang="ts">
// User Logs tab (legacy permission.vue `section=user-logs`): the logs matching the filters, loaded in chunks.
import { computed, onBeforeUnmount, ref } from 'vue';
import { ExportDialog } from '@/app/export';
import { DatasetChangedError } from '@/platform/data';
import {
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiButton,
  UiPagination,
  UiResultBar,
  UiStaleNotice,
  type DataColumn,
  type DataSort,
  UiTableSearch,
} from '@/ui/primitives';
import { useLogsTab } from '../composables/useLogsTab';
import {
  hasFile,
  LOG_COLUMNS,
  LOG_FILTERS,
  logCellText,
  linksUrl,
  payloadOf,
  pagePath,
  type LogRow,
} from '../model/logs';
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
const TIME_COLUMN: DataColumn = { key: 'created_at', label: 'Timestamp' };

// Row details: the full URL (copy / open) and its parameters, under the row.
const hasDetail = (row: LogRow): boolean => row.url !== '';
// Open rows on this page; Expand all / Collapse all act on the rows shown (paging closes them).
const expanded = ref<string[]>([]);
const expandable = computed(() => table.visibleRows.value.filter(hasDetail).map((r) => r.id));
const allOpen = computed(
  () => expandable.value.length > 0 && expandable.value.every((id) => expanded.value.includes(id)),
);
const expandAll = (): void => {
  expanded.value = [...expandable.value];
};
const collapseAll = (): void => {
  expanded.value = [];
};
const detailLabel = (row: LogRow): string => `Details for ${row.user_name}, ${text(row, TIME_COLUMN)}`;
const copied = ref<string | null>(null);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;
async function copyUrl(row: LogRow): Promise<void> {
  try {
    await navigator.clipboard.writeText(row.url);
    copied.value = row.id;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      copied.value = null;
    }, 2000);
  } catch {
    tab.notify('The URL could not be copied; select it and copy it instead.');
  }
}
onBeforeUnmount(() => {
  clearTimeout(copiedTimer);
});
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
      <div v-if="expandable.length && !chunkError" class="logs-tab__tools" role="group" aria-label="Row details">
        <UiButton size="sm" variant="ghost" icon="chevron-down" :disabled="allOpen" @click="expandAll">
          Expand all
        </UiButton>
        <UiButton size="sm" variant="ghost" icon="chevron-up" :disabled="expanded.length === 0" @click="collapseAll">
          Collapse all
        </UiButton>
      </div>
    </UiResultBar>
    <UiStaleNotice v-if="stale" />

    <UiEmptyState
      v-if="logs.status.value === 'idle'"
      variant="first-time"
      title="Choose a period, then press Search"
      description="Lists what users opened and downloaded in the period, newest first."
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
        v-model:expanded="expanded"
        :highlight="table.keyword.value"
        :columns="columns"
        :rows="table.visibleRows.value"
        :cell-text="text"
        :loading="logs.isLoading.value || table.loading.value"
        caption="User logs"
        :has-detail="hasDetail"
        :detail-label="detailLabel"
      >
        <template #toolbar>
          <UiTableSearch
            :model-value="table.keyword.value"
            :matching="table.total.value"
            :total="table.rowCount.value"
            label="Search logs"
            :disabled="!table.complete.value"
            hint="Search works once every row is loaded."
            @update:model-value="table.setKeyword"
          />
        </template>
        <template #cell="{ row, column, text: cell }">
          <!-- The page path only, on one line; the full URL and its parameters are in the row's details. -->
          <a
            v-if="column.key === 'url' && linksUrl(row) && row.url"
            :href="row.url"
            target="_blank"
            rel="noopener noreferrer"
            class="logs-tab__path"
            >{{ pagePath(row.url) }}</a
          >
          <span v-else-if="column.key === 'url'" class="logs-tab__path">{{ pagePath(row.url) }}</span>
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
        <template #detail="{ row }">
          <div class="logs-detail">
            <section class="logs-detail__block" :aria-label="`Full URL, ${detailLabel(row)}`">
              <p class="logs-detail__label">Full URL</p>
              <p class="logs-detail__url">{{ row.url }}</p>
              <div class="logs-detail__actions">
                <UiButton size="sm" icon="copy" @click="copyUrl(row)">
                  {{ copied === row.id ? 'Copied' : 'Copy URL' }}
                </UiButton>
                <a
                  v-if="linksUrl(row)"
                  :href="row.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="jv-button jv-button--sm"
                  >Open page</a
                >
              </div>
              <span class="jv-visually-hidden" aria-live="polite">{{ copied === row.id ? 'URL copied' : '' }}</span>
            </section>
            <section class="logs-detail__block" :aria-label="`Payload, ${detailLabel(row)}`">
              <p class="logs-detail__label">
                Payload <span class="logs-detail__count">{{ payloadOf(row.url).length }}</span>
              </p>
              <dl v-if="payloadOf(row.url).length" class="logs-detail__params">
                <div v-for="([key, value], i) in payloadOf(row.url)" :key="i" class="logs-detail__param">
                  <dt>{{ key }}</dt>
                  <dd>{{ value || '(empty)' }}</dd>
                </div>
              </dl>
              <p v-else class="logs-detail__none">No parameters in this URL.</p>
            </section>
          </div>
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

.logs-tab__tools {
  display: flex;
  gap: var(--jv-space-1);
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

.logs-tab__path {
  display: block;
  max-width: 228px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// Date and time on one line, so every row has the same height.
.logs-tab :deep(tbody th[scope='row']) {
  white-space: nowrap;
}

// Row details: the full URL beside its parameters (stacked on narrow screens). The table keeps them in view while
// it scrolls sideways.
.logs-detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--jv-space-4) var(--jv-space-6);
  max-width: 960px;
  padding: var(--jv-space-3) var(--jv-space-4);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-md);
  background: var(--jv-color-bg-surface);

  @include bp.up(tablet) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}

.logs-detail__label {
  display: flex;
  gap: var(--jv-space-2);
  align-items: center;
  margin: 0 0 var(--jv-space-2);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
  font-weight: var(--jv-font-weight-heading);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.logs-detail__count {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--jv-color-bg-muted);
  color: var(--jv-color-text-strong);
  letter-spacing: 0;
}

.logs-detail__url {
  margin: 0 0 var(--jv-space-2);
  font-size: var(--jv-font-size-sm);
  overflow-wrap: anywhere;
}

.logs-detail__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
}

.logs-detail__params {
  display: grid;
  gap: 0;
  max-height: 240px;
  margin: 0;
  overflow-y: auto;
  font-size: var(--jv-font-size-sm);
}

.logs-detail__param {
  display: grid;
  grid-template-columns: minmax(96px, 2fr) minmax(0, 3fr);
  gap: var(--jv-space-3);
  padding: var(--jv-space-1) 0;
  border-bottom: 1px solid var(--jv-color-border-row);

  &:last-child {
    border-bottom: 0;
  }

  dt {
    color: var(--jv-color-text-muted);
    overflow-wrap: anywhere;
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
}

.logs-detail__none {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}
</style>
