<script setup lang="ts">
// The chosen report's filters (legacy: the fields shown for `export_file_type`). Only the filters the report's
// endpoint reads appear; editing them never requests anything. Export checks them and opens the export dialog.
import { computed, ref } from 'vue';
import { getConfig } from '@/platform/config';
import { startCase } from '@/platform/format/text';
import {
  UiButton,
  UiDateRangePicker,
  UiFormField,
  UiIcon,
  UiInput,
  UiMultiSelect,
  UiSelect,
  UiSpinner,
  UiTagsInput,
  type DateRangeValue,
  type MultiOption,
} from '@/ui/primitives';
import type { ExportReportPage } from '../composables/useExportReport';
import {
  AREAS,
  IDENTIFIERS,
  PERIOD_TYPES,
  REVIEW_TYPES,
  SEARCH_FILE_TYPES,
  shows,
  VALUE_MODES,
  VALUE_TYPES,
  type Field,
  type Report,
  type ReportFilters,
} from '../model/reports';

const props = defineProps<{ page: ExportReportPage; report: Report }>();
const page = props.page;

const f = computed(() => page.filters.value);
const on = (field: Field): boolean => shows(props.report, field, f.value);
const patch = (change: Partial<ReportFilters>): void => {
  page.filters.value = { ...page.filters.value, ...change };
};
/** A v-model for one filter. */
function bind<K extends keyof ReportFilters>(key: K) {
  return computed<ReportFilters[K]>({
    get: () => page.filters.value[key],
    set: (v) => {
      patch({ [key]: v });
    },
  });
}
/** A v-model for a select whose value is one of a fixed set. */
function choice(key: keyof ReportFilters) {
  return computed<string | null>({
    get: () => (page.filters.value[key] as string) || null,
    set: (v) => {
      patch({ [key]: v ?? '' });
    },
  });
}

const period = computed<DateRangeValue | null>({
  get: () => ({ start: f.value.start, end: f.value.end }),
  set: (v) => {
    if (v) patch({ start: v.start, end: v.end });
  },
});
const brands = bind('brands');
const platforms = bind('platforms');
const stores = bind('stores');
const orderTypes = bind('orderTypes');
const trackerSources = bind('trackerSources');
const reviewKeywords = bind('reviewKeywords');
const cities = bind('cities');
const provinces = bind('provinces');
const freebiesId = bind('freebiesId');
const numberOfSku = bind('numberOfSku');
const valueType = choice('valueType');
const valueMode = choice('valueMode');
const searchFileType = choice('searchFileType');
const periodType = choice('periodType');
const identifier = choice('identifier');
const reviewType = choice('reviewType');
const area = computed<string | null>({
  get: () => f.value.area,
  set: (v) => {
    // Another area starts with no places (legacy).
    if (v === 'city' || v === 'province') patch({ area: v, cities: [], provinces: [] });
  },
});

const brandOptions = computed<MultiOption[]>(() =>
  (page.brands.data.value ?? [])
    .filter((b) => b.id_brand)
    .map((b) => ({ value: b.id_brand, label: startCase(b.brand) })),
);
const platformOptions = computed<MultiOption[]>(() =>
  (page.platforms.data.value ?? []).map((p) => ({ value: p.order_platform, label: startCase(p.order_platform) })),
);
const storeOptions = computed<MultiOption[]>(() =>
  (page.stores.data.value ?? []).map((s) => ({ value: String(s.id), label: s.store_name })),
);
const orderTypeOptions = computed<MultiOption[]>(() =>
  (page.orderTypes.data.value ?? []).map((o) => ({ value: o, label: startCase(o) })),
);
const sourceOptions = computed<MultiOption[]>(() =>
  (page.trackerSources.data.value ?? []).map((s) => ({ value: s, label: startCase(s) })),
);
const cityOptions = computed<MultiOption[]>(() =>
  (page.cities.data.value ?? []).map((c) => ({ value: c.id, label: c.name })),
);
const provinceOptions = computed<MultiOption[]>(() =>
  (page.provinces.data.value ?? []).map((p) => ({ value: p.id, label: p.name })),
);

const errors = computed(() => page.errors.value);
const legacyLink = `${getConfig().VITE_LEGACY_APP_URL}/all-sociolla/export-report`;

const fileInput = ref<HTMLInputElement | null>(null);
function onFile(e: Event): void {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) void page.upload(file);
}
</script>

<template>
  <form class="report-filters" novalidate @submit.prevent="page.startExport">
    <div class="report-filters__grid">
      <UiFormField v-if="on('period')" label="Period" required :error="errors.period ?? null">
        <UiDateRangePicker v-model="period" :time-zone="page.timeZone.value" label="Period" />
      </UiFormField>

      <UiFormField v-if="on('platforms')" label="Platform">
        <UiMultiSelect
          v-model="platforms"
          :options="platformOptions"
          :loading="page.platforms.isLoading.value"
          label="Platform"
          placeholder="All platforms"
        />
      </UiFormField>
      <UiFormField
        v-if="on('stores')"
        label="Stores"
        v-bind="report.key === 'automation-query-gwp' ? { hint: 'For the offline store platforms you chose' } : {}"
      >
        <UiMultiSelect
          v-model="stores"
          :options="storeOptions"
          :loading="page.stores.isLoading.value"
          label="Stores"
          placeholder="All stores"
        />
      </UiFormField>
      <UiFormField v-if="on('brands')" label="Brand">
        <UiMultiSelect
          v-model="brands"
          :options="brandOptions"
          :loading="page.brands.isLoading.value"
          label="Brand"
          placeholder="All brands"
        />
      </UiFormField>
      <UiFormField v-if="on('orderTypes')" label="Order Type">
        <UiMultiSelect
          v-model="orderTypes"
          :options="orderTypeOptions"
          :loading="page.orderTypes.isLoading.value"
          label="Order Type"
          placeholder="All order types"
        />
      </UiFormField>

      <UiFormField v-if="on('searchFileType')" label="File Type">
        <UiSelect v-model="searchFileType" :options="SEARCH_FILE_TYPES" label="File Type" placeholder="Default" />
      </UiFormField>
      <UiFormField v-if="on('periodType')" label="Period Type" hint="How Per Period groups the searches">
        <UiSelect v-model="periodType" :options="PERIOD_TYPES" label="Period Type" placeholder="All" />
      </UiFormField>
      <UiFormField v-if="on('trackerSources')" label="Tracker Source">
        <UiMultiSelect
          v-model="trackerSources"
          :options="sourceOptions"
          :loading="page.trackerSources.isLoading.value"
          label="Tracker Source"
          placeholder="All sources"
        />
      </UiFormField>

      <UiFormField v-if="on('freebiesId')" label="Freebies ID" required :error="errors.freebiesId ?? null">
        <UiInput v-model="freebiesId" :invalid="!!errors.freebiesId" autocomplete="off" />
      </UiFormField>

      <UiFormField v-if="on('identifier')" label="Identifier" hint="What the file’s first column holds">
        <UiSelect v-model="identifier" :options="IDENTIFIERS" label="Identifier" />
      </UiFormField>
      <UiFormField v-if="on('reviewType')" label="Review Type">
        <UiSelect v-model="reviewType" :options="REVIEW_TYPES" label="Review Type" />
      </UiFormField>
      <UiFormField v-if="on('reviewKeywords')" label="Product Review" hint="Press Enter after each product">
        <UiTagsInput v-model="reviewKeywords" label="Product Review" placeholder="All products" />
      </UiFormField>
      <UiFormField
        v-if="on('reviewFile')"
        label="Users file (CSV)"
        required
        :error="errors.reviewFile ?? page.uploadError.value"
      >
        <div class="report-filters__file">
          <template v-if="page.uploadsEnabled">
            <input
              ref="fileInput"
              type="file"
              accept=".csv,text/csv,application/vnd.ms-excel"
              class="jv-visually-hidden"
              tabindex="-1"
              aria-hidden="true"
              @change="onFile"
            />
            <UiButton type="button" icon="upload" :loading="page.uploading.value" @click="fileInput?.click()">
              {{ f.reviewFile ? 'Replace file' : 'Choose CSV file' }}
            </UiButton>
            <span v-if="page.uploading.value" class="report-filters__file-name" role="status"
              ><UiSpinner :size="14" /> Uploading…</span
            >
            <span v-else-if="f.reviewFile" class="report-filters__file-name" role="status">
              <UiIcon name="check" :size="14" /> {{ f.reviewFile.name }}
            </span>
          </template>
          <p v-else class="report-filters__note">
            File upload is not set up in this Jarvis. Use
            <a :href="legacyLink">Export Report in the current Jarvis</a> for this report.
          </p>
        </div>
      </UiFormField>

      <UiFormField v-if="on('area')" label="Area">
        <UiSelect v-model="area" :options="AREAS" label="Area" />
      </UiFormField>
      <UiFormField v-if="on('area') && f.area === 'city'" label="City">
        <UiMultiSelect
          v-model="cities"
          :options="cityOptions"
          :loading="page.cities.isLoading.value"
          label="City"
          placeholder="All cities"
        />
      </UiFormField>
      <UiFormField v-if="on('area') && f.area === 'province'" label="Province">
        <UiMultiSelect
          v-model="provinces"
          :options="provinceOptions"
          :loading="page.provinces.isLoading.value"
          label="Province"
          placeholder="All provinces"
        />
      </UiFormField>
      <UiFormField v-if="on('numberOfSku')" label="Number of SKU" :error="errors.numberOfSku ?? null" hint="Empty: 100">
        <UiInput
          v-model="numberOfSku"
          type="number"
          min="1"
          inputmode="numeric"
          placeholder="100"
          :invalid="!!errors.numberOfSku"
        />
      </UiFormField>

      <UiFormField v-if="on('valueType')" label="Value Type">
        <UiSelect v-model="valueType" :options="VALUE_TYPES" label="Value Type" />
      </UiFormField>
      <UiFormField v-if="on('valueMode')" label="Value Mode">
        <UiSelect v-model="valueMode" :options="VALUE_MODES" label="Value Mode" />
      </UiFormField>
    </div>

    <div class="report-filters__actions">
      <template v-if="page.canExport.value">
        <UiButton type="submit" variant="primary" icon="download" :disabled="page.uploading.value">Export</UiButton>
        <UiButton type="button" icon="refresh" @click="page.reset">Reset</UiButton>
        <p class="report-filters__note">The file is built in the background and emailed to you.</p>
      </template>
      <p v-else class="report-filters__note">
        You can see this report but not export it. Ask an admin for its export permission.
      </p>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.report-filters {
  display: grid;
  gap: var(--jv-space-5);
}

.report-filters__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--jv-space-4);

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include bp.up(desktop) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.report-filters__file {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2) var(--jv-space-3);
  align-items: center;
}

.report-filters__file-name {
  display: inline-flex;
  gap: var(--jv-space-1);
  align-items: center;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: var(--jv-font-size-sm);
}

.report-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2) var(--jv-space-3);
  align-items: center;
  padding-top: var(--jv-space-4);
  border-top: 1px solid var(--jv-color-border-row);
}

.report-filters__note {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.report-filters__note a {
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
