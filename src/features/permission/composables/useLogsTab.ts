// User Logs tab state (ADR-014 / ADR-015). Search runs two loads for the same applied filters:
//   logs     the first 100 matching logs and their count; later pages load as needed; a sort is one request.
//   summary  visits and downloads by page and the download success rate, for the searched period (the
//            statistics endpoints take only a period). Each fails on its own.

import { computed, type ComputedRef, type Ref } from 'vue';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import type { ExportPlan } from '@/platform/export';
import { ProgressiveDataset, useProgressiveTable, type ProgressiveTable } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { fetchLogSummary, LOGS_ENDPOINT, LOGS_KEY, logsSource, type LogSummary } from '../api/permission';
import { sameValues, type FilterValues } from '../model/filters';
import { defaultLogValues, LOG_FILTERS, logsFilterOf, logsInvalidReason, type LogRow } from '../model/logs';
import { useTabFilters } from './useTabFilters';

export interface AppliedLogs {
  values: FilterValues;
  filter: string;
  period: { $gte: string; $lte: string };
}

export interface LogsTab {
  canExport: ComputedRef<boolean>;
  timeZone: ComputedRef<string>;
  values: Ref<FilterValues>;
  logs: SearchQuery<AppliedLogs, ProgressiveDataset<LogRow>>;
  summary: SearchQuery<AppliedLogs, LogSummary>;
  table: ProgressiveTable<LogRow>;
  filtersChanged: ComputedRef<boolean>;
  submit: () => Promise<void>;
  reset: () => Promise<void>;
  notify: (message: string) => void;
  exportPlan: ComputedRef<ExportPlan | null>;
}

export function useLogsTab(now: () => Date = () => new Date()): LogsTab {
  const session = useSessionStore();
  const filters = useTabFilters(LOG_FILTERS, 'user-logs', {
    defaults: (tz) => defaultLogValues(now(), tz),
    invalidReason: logsInvalidReason,
    filterOf: logsFilterOf,
  });

  const logs = useSearchQuery<AppliedLogs, ProgressiveDataset<LogRow>>({
    key: (a) => ['general-config', 'user-logs', filters.country.value, a.filter],
    fetch: async (a, signal) => {
      const dataset = await ProgressiveDataset.open(
        logsSource(session.http(), a.filter),
        session.loadingStrategy().chunkSize,
        null,
        signal,
      );
      signal.addEventListener(
        'abort',
        () => {
          dataset.dispose();
        },
        { once: true },
      );
      return dataset;
    },
    scope: () => [filters.country.value],
  });
  const summary = useSearchQuery<AppliedLogs, LogSummary>({
    key: (a) => ['general-config', 'user-logs', 'summary', filters.country.value, a.period],
    fetch: (a, signal) => fetchLogSummary(session.http(), a.period, signal),
    scope: () => [filters.country.value],
  });
  const table = useProgressiveTable<LogRow>(logs.data, {
    valueFor: (row, key) => (key === 'created_at' ? Date.parse(row.created_at) || null : row[key as keyof LogRow]),
  });

  const filtersChanged = computed(() => {
    const a = logs.applied.value;
    return a !== null && !sameValues(a.values, filters.values.value);
  });

  let submitting = false;
  async function submit(): Promise<void> {
    if (submitting || logs.isLoading.value) return;
    submitting = true;
    try {
      const applied = await filters.apply();
      if (!applied) return;
      const parsed = JSON.parse(applied.filter) as { created_at?: { $gte?: string; $lte?: string } };
      const period = { $gte: parsed.created_at?.$gte ?? '', $lte: parsed.created_at?.$lte ?? '' };
      const a: AppliedLogs = { ...applied, period };
      await Promise.all([logs.submit(a), summary.submit(a)]);
    } finally {
      submitting = false;
    }
  }

  async function reset(): Promise<void> {
    logs.clear();
    summary.clear();
    table.resetView();
    await filters.clear();
  }

  // Legacy onDownloadCsv: GET /user-logs with the searched filter, newest first (worker general-config-user-logs).
  // The API refuses it without export-data, so the button needs it too.
  const exportPlan = computed<ExportPlan | null>(() => {
    const a = logs.applied.value;
    if (!a) return null;
    return {
      fileName: 'User Logs',
      roleKey: LOGS_KEY,
      formats: ['csv'],
      server: { request: () => ({ url: LOGS_ENDPOINT, params: { filter: a.filter, sort: '-created_at' } }) },
    };
  });

  return {
    canExport: computed(() => hasAccess(session.state.session, LOGS_KEY, 'export-data')),
    timeZone: filters.timeZone,
    values: filters.values,
    logs,
    summary,
    table,
    filtersChanged,
    submit,
    reset,
    notify: (message) => {
      session.toastError(message);
    },
    exportPlan,
  };
}
