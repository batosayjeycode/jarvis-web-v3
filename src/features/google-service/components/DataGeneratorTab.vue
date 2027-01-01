<script setup lang="ts">
// Data Generator (legacy google-services/data-generator.vue): Data Preview (pick GA4 fields, Generate, Save
// Query, Export) and Saved Query (list, Apply Search, Delete). See ../README.md.
import { computed, ref } from 'vue';
import { ExportDialog } from '@/app/export';
import {
  UiButton,
  UiConfirmDialog,
  UiEmptyState,
  UiErrorState,
  UiFormField,
  UiInput,
  UiSkeleton,
  UiTabs,
  type DataSort,
  type TabItem,
  UiResultBar,
  UiStaleNotice,
} from '@/ui/primitives';
import { useDataGenerator, type GeneratorView } from '../composables/useDataGenerator';
import type { GaScope } from '../model/filters';
import GaFieldPicker from './GaFieldPicker.vue';
import GaReportTable from './GaReportTable.vue';
import GaScopeFields from './GaScopeFields.vue';
import SaveQueryDialog from './SaveQueryDialog.vue';
import { detailOf, statusOf } from './ga-error';

const page = useDataGenerator();
const { report, reportTable, saved, savedTable } = page;

const VIEWS: TabItem[] = [
  { value: 'preview', label: 'Data Preview' },
  { value: 'saved', label: 'Saved Query' },
];
const activeView = computed({
  get: () => page.view.value,
  set: (v: string) => {
    void page.changeView(v as GeneratorView);
  },
});

const previewScope = computed<GaScope>({
  get: () => page.filters.value,
  set: (v) => {
    page.filters.value = { ...page.filters.value, ...v };
  },
});
const previewKeywords = computed({
  get: () => page.filters.value.keywords,
  set: (v: string) => {
    page.filters.value = { ...page.filters.value, keywords: v };
  },
});
const savedScope = computed<GaScope>({
  get: () => page.savedFilters.value,
  set: (v) => {
    page.savedFilters.value = { ...page.savedFilters.value, ...v };
  },
});
const savedKeywords = computed({
  get: () => page.savedFilters.value.keywords,
  set: (v: string) => {
    page.savedFilters.value = { ...page.savedFilters.value, keywords: v };
  },
});

const exportOpen = ref(false);
const saveOpen = ref(false);
const deleteId = ref<string | null>(null);
const confirmOpen = computed({
  get: () => deleteId.value !== null,
  set: (v: boolean) => {
    if (!v) deleteId.value = null;
  },
});
async function confirmDelete(): Promise<void> {
  if (deleteId.value && (await page.remove(deleteId.value))) deleteId.value = null;
}

const columns = computed(() => report.applied.value?.columns ?? []);
const reportRows = computed(() => report.data.value?.length ?? 0);
const savedCount = computed(() => saved.data.value?.length ?? 0);
const idOf = (row: Record<string, unknown>): string => (typeof row._id === 'string' ? row._id : '');
/** The form differs from the searched filters: the results shown are for the previous search. */
const stale = computed(() => page.filtersChanged.value && !report.isLoading.value);
const resultsAt = computed(() => (report.status.value === 'success' ? report.updatedAt.value : null));
</script>

<template>
  <div class="ga-tab">
    <UiTabs v-model="activeView" :tabs="VIEWS" label="Data Generator views">
      <template #preview>
        <form class="ga-form" @submit.prevent="page.generate()">
          <div class="ga-form__grid">
            <GaScopeFields
              v-model="previewScope"
              :time-zone="page.timeZone.value"
              :properties="page.properties.data.value ?? []"
              :properties-loading="page.properties.isLoading.value"
            />
            <UiFormField label="Keyword">
              <UiInput v-model="previewKeywords" />
            </UiFormField>
          </div>
          <div class="ga-form__actions">
            <UiButton type="submit" variant="primary" icon="search" :loading="report.isLoading.value"
              >Generate</UiButton
            >
            <UiButton type="button" icon="refresh" @click="page.resetPreview">Reset</UiButton>
          </div>
        </form>
        <hr class="ga-rule" />

        <div class="ga-generator">
          <aside class="ga-generator__fields" aria-label="Dimensions and metrics">
            <UiSkeleton v-if="page.metadata.isLoading.value" height="420px" />
            <UiErrorState
              v-else-if="page.metadata.isError.value"
              :status="statusOf(page.metadata.error.value)"
              v-bind="detailOf(page.metadata.error.value)"
              @retry="page.metadata.refetch"
            />
            <GaFieldPicker
              v-else-if="page.metadata.data.value"
              :metadata="page.metadata.data.value"
              :dimensions="page.filters.value.dimensions"
              :metrics="page.filters.value.metrics"
              :incompatible="page.incompatible.value"
              @toggle="page.toggle"
            />
            <p v-else class="ga-generator__hint">Select a property to see its dimensions and metrics.</p>
          </aside>

          <div class="ga-generator__result">
            <div class="ga-generator__head">
              <h2 class="ga-section__title">Data analytics</h2>
              <div class="ga-generator__actions">
                <UiButton
                  v-if="page.canExport.value && reportRows > 0"
                  variant="info"
                  icon="download"
                  :disabled="!page.exportPlan.value"
                  @click="exportOpen = true"
                >
                  Export
                </UiButton>
                <UiButton v-if="report.status.value === 'success'" icon="check" @click="saveOpen = true">
                  Save query
                </UiButton>
              </div>
            </div>
            <UiResultBar :updated-at="resultsAt" :stale="stale" />
            <UiStaleNotice v-if="stale" action="Generate" />
            <UiEmptyState
              v-if="report.status.value === 'idle'"
              variant="first-time"
              title="Pick dimensions and metrics, then press Generate"
              description="At least one dimension and one metric. Fields that cannot be combined in GA4 are disabled."
            />
            <UiSkeleton v-else-if="report.isLoading.value" height="360px" />
            <UiErrorState
              v-else-if="report.status.value === 'error'"
              :status="statusOf(report.error.value)"
              v-bind="detailOf(report.error.value)"
              @retry="report.retry"
            />
            <UiEmptyState
              v-else-if="reportRows === 0"
              variant="no-match"
              title="No data"
              description="GA4 has no data for these fields in this period. Try another period, keyword or fields."
              @clear-filters="page.resetPreview"
            />
            <GaReportTable
              v-else
              :columns="columns"
              :rows="reportTable.visibleRows.value"
              caption="Data analytics"
              :sort="reportTable.sort.value"
              :page="reportTable.page.value"
              :page-size="reportTable.pageSize.value"
              :total="reportTable.total.value"
              :keyword="reportTable.keyword.value"
              :row-count="reportTable.rowCount.value"
              wrap
              @update:keyword="reportTable.setKeyword"
              @update:sort="(v: DataSort | null) => reportTable.setSort(v)"
              @update:page="(v: number) => reportTable.setPage(v)"
              @update:page-size="(v: number) => reportTable.setPageSize(v)"
              @notice="page.notify"
            />
          </div>
        </div>
      </template>

      <template #saved>
        <form class="ga-form" @submit.prevent="page.searchSaved">
          <div class="ga-form__grid">
            <GaScopeFields
              v-model="savedScope"
              :time-zone="page.timeZone.value"
              :properties="page.properties.data.value ?? []"
              :properties-loading="page.properties.isLoading.value"
            />
            <UiFormField label="Keyword">
              <UiInput v-model="savedKeywords" />
            </UiFormField>
          </div>
          <div class="ga-form__actions">
            <UiButton type="submit" variant="primary" icon="search" :loading="saved.isLoading.value">Search</UiButton>
            <UiButton type="button" icon="refresh" @click="page.resetSaved">Reset</UiButton>
          </div>
        </form>
        <hr class="ga-rule" />

        <UiEmptyState
          v-if="saved.status.value === 'idle'"
          variant="first-time"
          title="Choose a period and property, then press Search"
          description="Lists the queries saved for the property whose period lies within the chosen period."
        />
        <UiSkeleton v-else-if="saved.isLoading.value" height="320px" />
        <UiErrorState
          v-else-if="saved.status.value === 'error'"
          :status="statusOf(saved.error.value)"
          v-bind="detailOf(saved.error.value)"
          @retry="saved.retry"
        />
        <UiEmptyState
          v-else-if="savedCount === 0"
          variant="no-match"
          title="No saved queries"
          description="No query was saved for this property in this period. Try another period, property or keyword."
          @clear-filters="page.resetSaved"
        />
        <GaReportTable
          v-else
          :columns="page.savedColumns"
          :rows="savedTable.visibleRows.value"
          caption="Saved queries"
          :sort="savedTable.sort.value"
          :page="savedTable.page.value"
          :page-size="savedTable.pageSize.value"
          :total="savedTable.total.value"
          :keyword="savedTable.keyword.value"
          :row-count="savedTable.rowCount.value"
          @update:keyword="savedTable.setKeyword"
          @update:sort="(v: DataSort | null) => savedTable.setSort(v)"
          @update:page="(v: number) => savedTable.setPage(v)"
          @update:page-size="(v: number) => savedTable.setPageSize(v)"
          @notice="page.notify"
        >
          <template #cell="{ row, column, text, foot }">
            <span v-if="column.key === 'action' && !foot" class="ga-saved__actions">
              <UiButton
                size="sm"
                variant="info"
                icon="search"
                :loading="page.applyingId.value === idOf(row)"
                @click="page.apply(idOf(row))"
              >
                Apply Search
              </UiButton>
              <UiButton
                size="sm"
                variant="danger"
                icon="trash"
                :loading="page.deletingId.value === idOf(row)"
                @click="deleteId = idOf(row)"
              >
                Delete
              </UiButton>
            </span>
            <template v-else>{{ text }}</template>
          </template>
        </GaReportTable>
      </template>
    </UiTabs>

    <SaveQueryDialog v-model:open="saveOpen" :saving="page.saving.value" :save="page.save" />
    <UiConfirmDialog
      v-model:open="confirmOpen"
      title="Delete this saved query?"
      message="It is removed for everyone and cannot be restored."
      confirm-label="Delete"
      danger
      :loading="page.deletingId.value !== null"
      @confirm="confirmDelete"
    />
    <ExportDialog v-model:open="exportOpen" :plan="page.exportPlan.value" />
  </div>
</template>

<style scoped lang="scss" src="./ga-tab.scss"></style>
<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.ga-generator {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-5);
  align-items: start;

  @include bp.up(desktop) {
    grid-template-columns: minmax(260px, 1fr) minmax(0, 2fr);
  }
}

.ga-generator__result {
  min-width: 0;
}

.ga-generator__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--jv-space-2);
  margin-bottom: var(--jv-space-2);

  .ga-section__title {
    margin: 0;
  }
}

.ga-generator__actions,
.ga-saved__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
}

.ga-saved__actions {
  flex-wrap: nowrap;
}

.ga-generator__hint {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}
</style>
