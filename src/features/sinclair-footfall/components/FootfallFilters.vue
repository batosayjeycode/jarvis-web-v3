<script setup lang="ts">
// Search form (legacy: Period, Period Type, Period compare with Compare, Store, Search, Reset, CSV). It edits the
// page's filterState through v-model and never requests data: only the Search button does (ADR-014). Legacy
// also never searched on a Period Type change (its watcher's search call did nothing without the button).
import { computed } from 'vue';
import {
  UiButton,
  UiDateRangePicker,
  UiFormField,
  UiMultiSelect,
  UiSelect,
  type DateRangeValue,
  type MultiOption,
} from '@/ui/primitives';
import type { StoreOption } from '@/features/resources';
import { isCompare, PERIOD_TYPES, type FootfallFilters, type PeriodType } from '../model/filters';

const model = defineModel<FootfallFilters>({ required: true });
const props = defineProps<{
  timeZone: string;
  stores: readonly StoreOption[];
  storesLoading: boolean;
  searching: boolean;
  canExport: boolean;
  exporting: boolean;
  /** CSV needs a result with rows. */
  hasResults: boolean;
}>();
const emit = defineEmits<{ search: []; reset: []; export: [] }>();

const patch = (change: Partial<FootfallFilters>): void => {
  model.value = { ...model.value, ...change };
};

const period = computed<DateRangeValue | null>({
  get: () => ({ start: model.value.start, end: model.value.end }),
  set: (v) => {
    if (v) patch({ start: v.start, end: v.end });
  },
});
const compare = computed<DateRangeValue | null>({
  get: () => ({ start: model.value.compareStart, end: model.value.compareEnd }),
  set: (v) => {
    if (v) patch({ compareStart: v.start, compareEnd: v.end });
  },
});
const periodType = computed<string | null>({
  get: () => model.value.period,
  set: (v) => {
    if (v && PERIOD_TYPES.some((p) => p.value === v)) patch({ period: v as PeriodType });
  },
});

const storeOptions = computed<MultiOption[]>(() =>
  props.stores.map((s) => ({ value: s.id_store, label: s.store_name })),
);
const storeValues = computed<string[]>({
  get: () => model.value.stores.map((s) => s.id_store),
  set: (ids) => {
    // A store from the URL keeps its saved label until the list has loaded.
    const byId = new Map([...model.value.stores, ...props.stores].map((s) => [s.id_store, s]));
    patch({
      stores: ids.flatMap((id) => {
        const s = byId.get(id);
        return s ? [{ id_store: s.id_store, store_name: s.store_name, store_alias: s.store_alias }] : [];
      }),
    });
  },
});
</script>

<template>
  <form class="footfall-filters" @submit.prevent="emit('search')">
    <div class="footfall-filters__grid">
      <UiFormField label="Period">
        <UiDateRangePicker v-model="period" :time-zone="timeZone" label="Period" />
      </UiFormField>
      <UiFormField label="Period Type">
        <UiSelect v-model="periodType" :options="PERIOD_TYPES" label="Period Type" />
      </UiFormField>
      <UiFormField v-if="isCompare(model)" label="Period compare">
        <UiDateRangePicker v-model="compare" :time-zone="timeZone" label="Period compare" />
      </UiFormField>
      <UiFormField label="Store" class="footfall-filters__wide">
        <UiMultiSelect
          v-model="storeValues"
          :options="storeOptions"
          :loading="storesLoading"
          label="Store"
          placeholder="All stores"
        />
      </UiFormField>
    </div>
    <div class="footfall-filters__actions">
      <UiButton type="submit" variant="primary" icon="search" :loading="searching">Search</UiButton>
      <UiButton type="button" variant="warning" @click="emit('reset')">Reset</UiButton>
      <UiButton
        v-if="canExport"
        type="button"
        variant="info"
        icon="download"
        :loading="exporting"
        :disabled="!hasResults"
        @click="emit('export')"
      >
        CSV
      </UiButton>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.footfall-filters__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-3) var(--jv-space-4);
  align-items: start;

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include bp.up(desktop) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.footfall-filters__wide {
  @include bp.up(desktop) {
    grid-column: span 2;
  }
}

.footfall-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin-top: var(--jv-space-3);
}
</style>
