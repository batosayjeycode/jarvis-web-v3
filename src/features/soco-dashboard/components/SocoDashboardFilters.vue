<script setup lang="ts">
// Search form (legacy: Period, Acquisition Source, Area, City or Province, Search, Reset, PDF). It edits the
// page's filterState through v-model and never requests data: only Search does (ADR-014). Changing Area clears
// the picked cities and provinces, as legacy's watcher did.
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
import type { PlaceOption } from '@/features/resources';
import { AREAS, startCase, type SocoFilters } from '../model/filters';

const model = defineModel<SocoFilters>({ required: true });
const props = defineProps<{
  timeZone: string;
  cities: readonly PlaceOption[];
  provinces: readonly PlaceOption[];
  sources: readonly string[];
  optionsLoading: { cities: boolean; provinces: boolean; sources: boolean };
  searching: boolean;
  canExport: boolean;
  /** The PDF is being made. */
  exporting: boolean;
  /** PDF needs a finished search. */
  hasResults: boolean;
}>();
const emit = defineEmits<{ search: []; reset: []; export: [] }>();

const patch = (change: Partial<SocoFilters>): void => {
  model.value = { ...model.value, ...change };
};

const period = computed<DateRangeValue | null>({
  get: () => ({ start: model.value.start, end: model.value.end }),
  set: (v) => {
    if (v) patch({ start: v.start, end: v.end });
  },
});

const area = computed<string | null>({
  get: () => model.value.area,
  set: (v) => {
    if ((v === 'city' || v === 'province') && v !== model.value.area) patch({ area: v, cities: [], provinces: [] });
  },
});

const sourceOptions = computed<MultiOption[]>(() =>
  [...new Set([...props.sources, ...model.value.funnels])].map((s) => ({ value: s, label: startCase(s) })),
);
const funnels = computed<string[]>({
  get: () => model.value.funnels,
  set: (v) => {
    patch({ funnels: v });
  },
});

/** A place from the URL keeps its saved name until the list has loaded. */
function placeModel(key: 'cities' | 'provinces', list: () => readonly PlaceOption[]) {
  return {
    options: computed<MultiOption[]>(() => {
      const known = new Map([...model.value[key], ...list()].map((p) => [p.id, p]));
      return [...known.values()].map((p) => ({ value: p.id, label: p.name }));
    }),
    values: computed<string[]>({
      get: () => model.value[key].map((p) => p.id),
      set: (ids) => {
        const known = new Map([...model.value[key], ...list()].map((p) => [p.id, p]));
        patch({ [key]: ids.flatMap((id) => (known.has(id) ? [known.get(id) as PlaceOption] : [])) });
      },
    }),
  };
}
const city = placeModel('cities', () => props.cities);
const province = placeModel('provinces', () => props.provinces);
const cityOptions = city.options;
const cityValues = city.values;
const provinceOptions = province.options;
const provinceValues = province.values;
</script>

<template>
  <form class="soco-filters" @submit.prevent="emit('search')">
    <div class="soco-filters__grid">
      <UiFormField label="Period">
        <UiDateRangePicker v-model="period" :time-zone="timeZone" label="Period" />
      </UiFormField>
      <UiFormField label="Acquisition Source" class="soco-filters__wide">
        <UiMultiSelect
          v-model="funnels"
          :options="sourceOptions"
          :loading="optionsLoading.sources"
          label="Acquisition Source"
          placeholder="All sources"
        />
      </UiFormField>
      <UiFormField label="Area">
        <UiSelect v-model="area" :options="AREAS" label="Area" />
      </UiFormField>
      <UiFormField v-if="model.area === 'city'" label="City" class="soco-filters__wide">
        <UiMultiSelect
          v-model="cityValues"
          :options="cityOptions"
          :loading="optionsLoading.cities"
          label="City"
          placeholder="All cities"
        />
      </UiFormField>
      <UiFormField v-else label="Province" class="soco-filters__wide">
        <UiMultiSelect
          v-model="provinceValues"
          :options="provinceOptions"
          :loading="optionsLoading.provinces"
          label="Province"
          placeholder="All provinces"
        />
      </UiFormField>
    </div>
    <div class="soco-filters__actions">
      <UiButton type="submit" variant="primary" icon="search" :loading="searching">Search</UiButton>
      <UiButton type="button" icon="refresh" @click="emit('reset')">Reset</UiButton>
      <UiButton
        v-if="canExport"
        type="button"
        variant="info"
        icon="download"
        :disabled="!hasResults"
        :loading="exporting"
        @click="emit('export')"
      >
        PDF
      </UiButton>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.soco-filters__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-3) var(--jv-space-4);
  align-items: start;

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include bp.up(desktop) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.soco-filters__wide {
  @include bp.up(desktop) {
    grid-column: span 2;
  }
}

.soco-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin-top: var(--jv-space-3);
}
</style>
