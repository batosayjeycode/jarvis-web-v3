<script setup lang="ts">
// Filter form (legacy filter-form.vue with `isAutoLoad: false`). It edits the page's filterState
// through v-model and never requests data: only the Search button does (ADR-014).
import { computed } from 'vue';
import {
  UiButton,
  UiDateRangePicker,
  UiFormField,
  UiInput,
  UiMultiSelect,
  UiSelect,
  UiTagsInput,
  type DateRangeValue,
  type MultiOption,
} from '@/ui/primitives';
import {
  VALUE_MODES,
  VALUE_TYPES,
  type BrandRef,
  type ContributionFilters,
  type StoreRef,
  type ValueMode,
  type ValueType,
} from '../model/filters';
import type { ContributionTab } from '../model/tabs';

const model = defineModel<ContributionFilters>({ required: true });
const props = defineProps<{
  tab: ContributionTab;
  timeZone: string;
  stores: readonly StoreRef[];
  storesLoading: boolean;
  brands: readonly BrandRef[];
  brandsLoading: boolean;
  searching: boolean;
  canExport: boolean;
  exporting: boolean;
}>();
const emit = defineEmits<{ search: []; reset: []; export: [] }>();

const patch = (change: Partial<ContributionFilters>): void => {
  model.value = { ...model.value, ...change };
};

const period = computed<DateRangeValue | null>({
  get: () => ({ start: model.value.start, end: model.value.end }),
  set: (v) => {
    if (v) patch({ start: v.start, end: v.end });
  },
});

const categories = computed<string[]>({
  get: () => model.value.categories,
  set: (v) => {
    patch({ categories: v });
  },
});

const storeOptions = computed<MultiOption[]>(() =>
  props.stores.map((s) => ({ value: s.id_store, label: s.store_name })),
);
const storeValues = computed<string[]>({
  get: () => model.value.stores.map((s) => s.id_store),
  set: (ids) => {
    const byId = new Map([...props.stores, ...model.value.stores].map((s) => [s.id_store, s]));
    patch({
      stores: ids.flatMap((id) => {
        const s = byId.get(id);
        return s ? [{ id: s.id, id_store: s.id_store, store_name: s.store_name }] : [];
      }),
    });
  },
});

const brandOptions = computed<MultiOption[]>(() => props.brands.map((b) => ({ value: String(b.id), label: b.brand })));
const brandValues = computed<string[]>({
  get: () => model.value.brands.map((b) => String(b.id)),
  set: (ids) => {
    const byId = new Map([...props.brands, ...model.value.brands].map((b) => [String(b.id), b]));
    patch({
      brands: ids.flatMap((id) => {
        const b = byId.get(id);
        return b ? [{ id: b.id, brand: b.brand }] : [];
      }),
    });
  },
});

const valueType = computed<string | null>({
  get: () => model.value.valueType || null,
  set: (v) => {
    patch({ valueType: (v ?? '') as ValueType | '' });
  },
});
const valueMode = computed<string | null>({
  get: () => model.value.valueMode || null,
  set: (v) => {
    patch({ valueMode: (v ?? '') as ValueMode | '' });
  },
});
const top = computed<string>({
  get: () => (model.value.top === null ? '' : String(model.value.top)),
  set: (v) => {
    patch({ top: /^\d+$/.test(v.trim()) ? Number(v.trim()) : null });
  },
});
</script>

<template>
  <form class="contribution-filters" @submit.prevent="emit('search')">
    <div class="contribution-filters__grid">
      <UiFormField label="Period" class="contribution-filters__period">
        <UiDateRangePicker v-model="period" :time-zone="timeZone" label="Period" />
      </UiFormField>
      <UiFormField v-if="tab.section === 'category'" label="Categories" class="contribution-filters__wide">
        <UiTagsInput v-model="categories" label="Categories" placeholder="Type categories" />
      </UiFormField>
      <UiFormField v-else label="Brands" class="contribution-filters__wide">
        <UiMultiSelect
          v-model="brandValues"
          :options="brandOptions"
          :loading="brandsLoading"
          label="Brands"
          placeholder="All brands"
        />
      </UiFormField>
      <UiFormField label="Value Type">
        <UiSelect v-model="valueType" :options="VALUE_TYPES" label="Value Type" />
      </UiFormField>
      <UiFormField label="Value Mode">
        <UiSelect v-model="valueMode" :options="VALUE_MODES" label="Value Mode" />
      </UiFormField>
      <UiFormField label="Top">
        <UiInput v-model="top" type="number" />
      </UiFormField>
      <UiFormField label="Stores" class="contribution-filters__wide">
        <UiMultiSelect
          v-model="storeValues"
          :options="storeOptions"
          :loading="storesLoading"
          label="Stores"
          placeholder="All stores"
        />
      </UiFormField>
    </div>
    <div class="contribution-filters__actions">
      <UiButton type="submit" variant="primary" icon="search" :loading="searching">Search</UiButton>
      <UiButton type="button" variant="warning" @click="emit('reset')">Reset</UiButton>
      <UiButton
        v-if="canExport"
        type="button"
        variant="info"
        icon="download"
        :loading="exporting"
        @click="emit('export')"
      >
        CSV
      </UiButton>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.contribution-filters__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-3) var(--jv-space-4);

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include bp.up(desktop) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.contribution-filters__period,
.contribution-filters__wide {
  @include bp.up(desktop) {
    grid-column: span 2;
  }
}

.contribution-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin-top: var(--jv-space-3);
}
</style>
