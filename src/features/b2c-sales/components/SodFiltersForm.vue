<script setup lang="ts">
// Sales Operation Dashboard filter form (legacy sales-new.vue filters for this tab). It edits the page's
// filters through v-model and never requests data: only Search does (ADR-014). The main fields show; the rest
// fold under "More filters" (open when one of them is set).
import { computed, ref } from 'vue';
import {
  UiButton,
  UiDateRangePicker,
  UiFormField,
  UiMultiSelect,
  UiSelect,
  type DateRangeValue,
  type MultiOption,
} from '@/ui/primitives';
import {
  activeInOptions,
  BRAND_TYPES,
  PERIOD_TYPES,
  VALUE_MODES,
  VALUE_TYPES,
  type BrandType,
  type FilterOptionRef,
  type PeriodType,
  type SodFilters,
  type ValueMode,
  type ValueType,
} from '../model/filters';
import { startCase } from '../model/filter-info';
import type { SalesOperation } from '../composables/useSalesOperation';

const model = defineModel<SodFilters>({ required: true });
const props = defineProps<{ page: SalesOperation }>();
const emit = defineEmits<{ search: []; reset: [] }>();

const patch = (change: Partial<SodFilters>): void => {
  model.value = { ...model.value, ...change };
};
const field = <K extends keyof SodFilters>(key: K) =>
  computed<SodFilters[K]>({
    get: () => model.value[key],
    set: (v) => {
      patch({ [key]: v });
    },
  });
const range = (key: 'main' | 'compare') =>
  computed<DateRangeValue | null>({
    get: () => model.value[key],
    set: (v) => {
      if (v) patch({ [key]: { start: v.start, end: v.end } });
    },
  });
const main = range('main');
const compare = range('compare');

const periodType = computed<string | null>({
  get: () => model.value.periodType,
  set: (v) => {
    if (v) patch({ periodType: v as PeriodType });
  },
});
const valueType = computed<string | null>({
  get: () => model.value.valueType,
  set: (v) => {
    if (v) patch({ valueType: v as ValueType });
  },
});
const valueMode = computed<string | null>({
  get: () => model.value.valueMode,
  set: (v) => {
    if (v) patch({ valueMode: v as ValueMode });
  },
});
// The select cannot hold an empty value: "All" is ALL here and '' in the filters.
const ALL = '__all';
const toSelect = (v: string): string => v || ALL;
const fromSelect = (v: string | null): string => (v === null || v === ALL ? '' : v);
const withAll = (list: readonly { value: string; label: string }[]) =>
  list.map((o) => ({ value: toSelect(o.value), label: o.label }));

const brandType = computed<string | null>({
  get: () => toSelect(model.value.brandType),
  set: (v) => {
    patch({ brandType: fromSelect(v) as BrandType });
  },
});
const brandTypes = computed(() =>
  withAll(props.page.internalBrandOnly.value ? BRAND_TYPES.filter((b) => b.value === 'exclusive') : BRAND_TYPES),
);
// Legacy watcher: another business unit clears Platform and Stores.
const businessUnit = computed<string | null>({
  get: () => toSelect(model.value.businessUnit),
  set: (v) => {
    const next = fromSelect(v);
    if (next !== model.value.businessUnit) patch({ businessUnit: next, platforms: [], stores: [] });
  },
});
const businessUnitOptions = computed(() => withAll(props.page.businessUnits.value));
const groupPlatform = computed<string | null>({
  get: () => toSelect(model.value.groupPlatform),
  set: (v) => {
    patch({ groupPlatform: fromSelect(v) });
  },
});
const groupPlatformOptions = computed(() =>
  withAll([
    { value: '', label: 'All' },
    ...(props.page.groupPlatforms.data.value ?? []).map((g) => ({ value: g, label: g })),
  ]),
);

const platforms = field('platforms');
const platformOptions = computed<MultiOption[]>(() =>
  props.page.platformsFor(model.value.businessUnit).map((p) => ({ value: p, label: startCase(p) })),
);
const orderTypes = field('orderTypes');
const orderTypeOptions = computed<MultiOption[]>(() =>
  (props.page.orderTypes.data.value ?? []).map((o) => ({ value: o, label: startCase(o) })),
);
const activeIn = field('activeIn');
const activeInList = computed<MultiOption[]>(() =>
  activeInOptions(props.page.country.value).map((a) => ({ value: a, label: a.replace(/_vn$/, '') })),
);

const storeOptions = computed<MultiOption[]>(() =>
  (props.page.stores.data.value ?? []).map((s) => ({ value: s.id_store, label: s.store_name })),
);
const storeValues = computed<string[]>({
  get: () => model.value.stores.map((s) => s.id_store),
  set: (ids) => {
    const byId = new Map([...(props.page.stores.data.value ?? []), ...model.value.stores].map((s) => [s.id_store, s]));
    patch({
      stores: ids.flatMap((id) => {
        const s = byId.get(id);
        return s ? [{ id: s.id, id_store: s.id_store, store_name: s.store_name }] : [];
      }),
    });
  },
});

// Filter Option: searched on the server (2+ characters), grouped by category like legacy's tree.
const knownOptions = ref(new Map<string, FilterOptionRef>());
const optionList = computed<MultiOption[]>(() => {
  const found = (props.page.optionResults.data.value ?? []).flatMap((g) =>
    g.options.map((o) => ({ value: o.id, label: o.label, group: g.category })),
  );
  const ids = new Set(found.map((o) => o.value));
  const picked = model.value.filterOptions
    .filter((o) => !ids.has(o.id))
    .map((o) => ({ value: o.id, label: o.label, group: o.category }));
  return [...picked, ...found];
});
const filterOptions = computed<string[]>({
  get: () => model.value.filterOptions.map((o) => o.id),
  set: (ids) => {
    for (const g of props.page.optionResults.data.value ?? [])
      for (const o of g.options) knownOptions.value.set(o.id, { id: o.id, label: o.label, category: g.category });
    for (const o of model.value.filterOptions) knownOptions.value.set(o.id, o);
    patch({ filterOptions: ids.flatMap((id) => knownOptions.value.get(id) ?? []) });
  },
});
const onOptionSearch = (q: string): void => {
  props.page.searchOptions(q);
};
const optionsLoading = computed(
  () => props.page.optionKeyword.value.trim().length >= 2 && props.page.optionResults.isFetching.value,
);

const moreCount = computed(() => {
  const f = model.value;
  return [
    f.platforms.length,
    f.stores.length,
    f.orderTypes.length,
    f.valueMode !== 'before_discount',
    f.brandType !== '' && !props.page.internalBrandOnly.value,
    f.groupPlatform,
  ].filter(Boolean).length;
});
const showMore = ref(moreCount.value > 0);
</script>

<template>
  <form class="sod-filters" novalidate @submit.prevent="emit('search')">
    <div class="sod-filters__grid">
      <UiFormField label="Main Period (MP)" class="sod-filters__wide">
        <UiDateRangePicker v-model="main" :time-zone="page.timeZone.value" label="Main Period (MP)" />
      </UiFormField>
      <UiFormField label="Compare Period (CP)" class="sod-filters__wide">
        <UiDateRangePicker v-model="compare" :time-zone="page.timeZone.value" label="Compare Period (CP)" />
      </UiFormField>
      <UiFormField label="Period Type">
        <UiSelect v-model="periodType" :options="PERIOD_TYPES" label="Period Type" />
      </UiFormField>
      <UiFormField label="Value Type">
        <UiSelect v-model="valueType" :options="VALUE_TYPES" label="Value Type" />
      </UiFormField>
      <UiFormField v-if="page.businessUnits.value.length > 1" label="Business Unit">
        <UiSelect v-model="businessUnit" :options="businessUnitOptions" label="Business Unit" />
      </UiFormField>
      <UiFormField label="Filter Option" hint="Type at least 2 characters." class="sod-filters__wide">
        <UiMultiSelect
          v-model="filterOptions"
          :options="optionList"
          :loading="optionsLoading"
          remote
          label="Filter Option"
          placeholder="Brands, products, categories or owners"
          @search="onOptionSearch"
        />
      </UiFormField>
    </div>

    <button
      type="button"
      class="sod-filters__toggle"
      :aria-expanded="showMore"
      aria-controls="sod-more-filters"
      @click="showMore = !showMore"
    >
      More filters
      <span v-if="moreCount" class="sod-filters__count">{{ moreCount }}</span>
      <span aria-hidden="true">{{ showMore ? '−' : '+' }}</span>
    </button>
    <div v-show="showMore" id="sod-more-filters" class="sod-filters__grid sod-filters__grid--more">
      <UiFormField label="Platform" class="sod-filters__wide">
        <UiMultiSelect
          v-model="platforms"
          :options="platformOptions"
          :loading="page.platforms.isPending.value"
          label="Platform"
          placeholder="All platforms"
        />
      </UiFormField>
      <UiFormField label="Stores" class="sod-filters__wide">
        <UiMultiSelect
          v-model="storeValues"
          :options="storeOptions"
          :loading="page.stores.isPending.value"
          label="Stores"
          placeholder="All stores"
        />
      </UiFormField>
      <UiFormField label="Active In">
        <UiMultiSelect v-model="activeIn" :options="activeInList" label="Active In" placeholder="Any" />
      </UiFormField>
      <UiFormField label="Order Type">
        <UiMultiSelect
          v-model="orderTypes"
          :options="orderTypeOptions"
          :loading="page.orderTypes.isPending.value"
          label="Order Type"
          placeholder="All order types"
        />
      </UiFormField>
      <UiFormField label="Value Mode">
        <UiSelect v-model="valueMode" :options="VALUE_MODES" label="Value Mode" />
      </UiFormField>
      <UiFormField label="Brand Type">
        <UiSelect v-model="brandType" :options="brandTypes" label="Brand Type" />
      </UiFormField>
      <UiFormField label="Group Platform">
        <UiSelect v-model="groupPlatform" :options="groupPlatformOptions" label="Group Platform" />
      </UiFormField>
    </div>

    <div class="sod-filters__actions">
      <UiButton type="submit" variant="primary" icon="search" :loading="page.searching.value">Search</UiButton>
      <UiButton type="button" icon="refresh" @click="emit('reset')">Reset</UiButton>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.sod-filters__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-3) var(--jv-space-4);

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include bp.up(desktop) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  &--more {
    margin-top: var(--jv-space-2);
  }
}

.sod-filters__wide {
  @include bp.up(desktop) {
    grid-column: span 2;
  }
}

.sod-filters__toggle {
  display: inline-flex;
  gap: var(--jv-space-2);
  align-items: center;
  margin-top: var(--jv-space-3);
  padding: var(--jv-space-1) 0;
  border: 0;
  background: none;
  color: var(--jv-color-action-primary);
  font: inherit;
  font-weight: var(--jv-font-weight-heading);
  cursor: pointer;
}

.sod-filters__count {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--jv-color-action-primary);
  color: var(--jv-color-text-inverse);
  font-size: var(--jv-font-size-sm);
}

.sod-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin-top: var(--jv-space-4);
  padding-top: var(--jv-space-4);
  border-top: 1px solid var(--jv-color-border-subtle);
}
</style>
