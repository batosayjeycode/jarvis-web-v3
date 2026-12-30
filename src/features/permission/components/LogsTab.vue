<script setup lang="ts">
// User Logs tab (legacy permission.vue `section=user-logs`): the logs matching the filters, loaded in chunks,
// then summaries of the searched period (download success rate, most visited pages, downloads by page).
import { computed, ref } from 'vue';
import { ExportDialog } from '@/app/export';
import { DatasetChangedError } from '@/platform/data';
import { UiChart } from '@/ui/chart';
import {
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiPagination,
  UiReportCard,
  UiResultBar,
  UiStaleNotice,
  type DataColumn,
  type DataSort,
} from '@/ui/primitives';
import { useLogsTab } from '../composables/useLogsTab';
import {
  downloadsChart,
  hasFile,
  LOG_COLUMNS,
  LOG_FILTERS,
  logCellText,
  linksUrl,
  payloadOf,
  periodText,
  rankDownloads,
  rankHeight,
  rankVisits,
  successRate,
  visitsChart,
  type LogRow,
} from '../model/logs';
import TabFiltersForm from './TabFiltersForm.vue';

const tab = useLogsTab();
const { logs, summary, table } = tab;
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

// Summaries of the searched period.
const period = computed(() => (summary.applied.value ? periodText(summary.applied.value.values) : ''));
const visits = computed(() => rankVisits(summary.data.value?.visits ?? []));
const downloads = computed(() => rankDownloads(summary.data.value?.downloads ?? []));
const rate = computed(() =>
  successRate(summary.data.value?.downloadTotal ?? 0, summary.data.value?.downloadSucceeded ?? 0),
);
const percent = (n: number): string => `${n.toFixed(1)}%`;
const showSummary = computed(() => summary.status.value !== 'idle');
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

    <section v-if="showSummary" class="logs-tab__summary" aria-labelledby="logs-summary-title">
      <div class="logs-tab__summary-head">
        <h2 id="logs-summary-title" class="logs-tab__summary-title">Summary of the period</h2>
        <p class="logs-tab__summary-note">{{ period }} · all users and pages; the other filters do not apply.</p>
      </div>
      <div class="logs-tab__cards">
        <UiReportCard
          title="CSV download success rate"
          :loading="summary.isLoading.value"
          :error="summary.error.value"
          skeleton-height="96px"
          class="logs-tab__rate-card"
          @retry="summary.retry"
        >
          <p v-if="rate.percent === null" class="logs-tab__empty">No CSV downloads in the period.</p>
          <div v-else class="logs-tab__rate">
            <p class="logs-tab__rate-value">{{ percent(rate.percent) }}</p>
            <div>
              <p class="logs-tab__rate-detail">
                {{ fmt(rate.succeeded) }} of {{ fmt(rate.total) }} downloads produced a file;
                {{ fmt(rate.failed) }} failed.
              </p>
              <div
                class="logs-tab__meter"
                role="img"
                :aria-label="`${percent(rate.percent)} succeeded, ${fmt(rate.failed)} failed`"
              >
                <span class="logs-tab__meter-ok" :style="{ width: `${rate.percent}%` }" />
              </div>
            </div>
          </div>
        </UiReportCard>
        <UiReportCard :loading="summary.isLoading.value" :error="summary.error.value" @retry="summary.retry">
          <p v-if="!visits.rows.length" class="logs-tab__empty">No tracked page visits in the period.</p>
          <template v-else>
            <UiChart
              :spec="visitsChart(visits)"
              :title="`Most visited pages (top ${String(visits.rows.length)})`"
              :height="rankHeight(visits.rows.length, false)"
            />
            <p v-if="visits.others" class="logs-tab__more">and {{ fmt(visits.others) }} more pages</p>
          </template>
        </UiReportCard>
        <UiReportCard :loading="summary.isLoading.value" :error="summary.error.value" @retry="summary.retry">
          <p v-if="!downloads.rows.length" class="logs-tab__empty">No CSV downloads in the period.</p>
          <template v-else>
            <UiChart
              :spec="downloadsChart(downloads)"
              :title="`CSV downloads by page, most failures first (top ${String(downloads.rows.length)})`"
              :height="rankHeight(downloads.rows.length, true)"
            />
            <p v-if="downloads.others" class="logs-tab__more">and {{ fmt(downloads.others) }} more pages</p>
          </template>
        </UiReportCard>
      </div>
    </section>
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
.logs-tab__note,
.logs-tab__more,
.logs-tab__summary-note {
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

.logs-tab__summary {
  margin-top: var(--jv-space-6);
  padding-top: var(--jv-space-4);
  border-top: 1px solid var(--jv-color-border);
}

.logs-tab__summary-head {
  margin-bottom: var(--jv-space-3);
}

.logs-tab__summary-title {
  margin: 0 0 var(--jv-space-1);
  font-size: var(--jv-font-size-h4);
}

.logs-tab__cards {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--jv-space-4);

  @include bp.up(desktop) {
    grid-template-columns: repeat(2, minmax(0, 1fr));

    .logs-tab__rate-card {
      grid-column: 1 / -1;
    }
  }
}

.logs-tab__empty {
  margin: 0;
  color: var(--jv-color-text-muted);
}

.logs-tab__rate {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2) var(--jv-space-6);
  align-items: center;

  > div {
    flex: 1 1 240px;
  }
}

.logs-tab__rate-value {
  margin: 0;
  font-size: 2rem;
  font-weight: var(--jv-font-weight-heading);
  line-height: 1.1;
}

.logs-tab__rate-detail {
  margin: 0 0 var(--jv-space-2);
}

.logs-tab__meter {
  overflow: hidden;
  height: 8px;
  border-radius: 999px;
  background: var(--jv-color-bg-muted);
}

.logs-tab__meter-ok {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--jv-chart-1, var(--jv-color-action-primary));
}
</style>
