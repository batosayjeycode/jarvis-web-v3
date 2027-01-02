<script setup lang="ts">
// All Sociolla > Export Report (legacy all-sociolla/export-report.vue, route AllSociollaExportReport): pick a
// report, set its filters and export it; the file is built in the background and emailed. See ../README.md.
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { ExportDialog } from '@/app/export';
import { UiCard, UiEmptyState, UiFormField, UiIcon, UiPageHeader, UiSelect } from '@/ui/primitives';
import ReportFilters from '../components/ReportFilters.vue';
import { MENU_NAME, useExportReport } from '../composables/useExportReport';

const page = useExportReport();
const configLink = `/general-config/user-role-permission-menu?menu_name=${MENU_NAME}`;

const reportOptions = computed(() => page.reports.value.map((r) => ({ value: r.key, label: r.name })));
const reportModel = computed<string | null>({
  get: () => page.report.value?.key ?? null,
  set: (v) => void page.chooseReport(v),
});
</script>

<template>
  <div class="export-report jv-page">
    <UiPageHeader
      title="Export Report"
      description="Reports built in the background and emailed to you: choose one, set its filters, then export."
    >
      <template v-if="page.canConfigure.value" #actions>
        <RouterLink :to="configLink" class="jv-button">
          <UiIcon name="cogs" :size="16" />
          Config Permission
        </RouterLink>
      </template>
    </UiPageHeader>

    <UiCard>
      <UiEmptyState
        v-if="!page.reports.value.length"
        variant="first-time"
        title="No reports for your role"
        description="Ask an admin for access to an Export Report."
      />
      <div v-else class="export-report__body">
        <UiFormField label="Report" required v-bind="page.report.value ? { hint: page.report.value.description } : {}">
          <UiSelect v-model="reportModel" :options="reportOptions" label="Report" placeholder="Choose a report" />
        </UiFormField>
        <ReportFilters v-if="page.report.value" :key="page.report.value.key" :page="page" :report="page.report.value" />
        <UiEmptyState
          v-else
          variant="first-time"
          title="Choose a report"
          :description="`${String(page.reports.value.length)} reports are available to you. Each has its own filters.`"
        />
      </div>
    </UiCard>

    <ExportDialog v-model:open="page.exportOpen.value" :plan="page.exportPlan.value" />
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.export-report__body {
  display: grid;
  gap: var(--jv-space-5);

  > :first-child {
    @include bp.up(tablet) {
      max-width: 480px;
    }
  }
}
</style>
