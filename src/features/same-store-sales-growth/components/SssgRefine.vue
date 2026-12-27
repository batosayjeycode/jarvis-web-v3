<script setup lang="ts">
// Column filters over the loaded rows (legacy table-header searches). They filter instantly and send
// nothing: every store of the searched years is already in memory (ADR-015).
import { computed } from 'vue';
import { UiCheckbox, UiFilterBar, UiFormField, UiInput, type AppliedFilter } from '@/ui/primitives';
import { emptyRefine, type SssgRefine } from '../model/refine';
import { formatOpeningDate } from '../model/rows';

const model = defineModel<SssgRefine>({ required: true });
const props = defineProps<{ years: readonly number[]; resultCount: number }>();

const patch = (change: Partial<SssgRefine>): void => {
  model.value = { ...model.value, ...change };
};
type TextKey = 'storeId' | 'storeName' | 'country' | 'openingFrom' | 'openingTo';
const textField = (key: TextKey) =>
  computed<string>({
    get: () => model.value[key],
    set: (v) => {
      patch({ [key]: v });
    },
  });
const storeId = textField('storeId');
const storeName = textField('storeName');
const country = textField('country');
// Native date inputs: typed dates and a year field (opening dates go back years), either end optional.
const openingFrom = textField('openingFrom');
const openingTo = textField('openingTo');
const activeOnly = computed<boolean>({
  get: () => model.value.activeOnly,
  set: (v) => {
    patch({ activeOnly: v });
  },
});
function compModel(year: number) {
  return computed<boolean>({
    get: () => model.value.compYears.includes(year),
    set: (on) => {
      const others = model.value.compYears.filter((y) => y !== year);
      patch({ compYears: on ? [...others, year].sort((a, b) => a - b) : others });
    },
  });
}
const comps = computed(() => props.years.map((year) => ({ year, model: compModel(year) })));

const day = (iso: string): string => formatOpeningDate(`${iso}T00:00:00Z`);
const chips = computed<AppliedFilter[]>(() => {
  const r = model.value;
  const list: AppliedFilter[] = [];
  if (r.storeId.trim()) list.push({ key: 'storeId', label: 'Store Id', value: r.storeId.trim() });
  if (r.storeName.trim()) list.push({ key: 'storeName', label: 'Store Name', value: r.storeName.trim() });
  if (r.country.trim()) list.push({ key: 'country', label: 'Country', value: r.country.trim() });
  if (r.openingFrom) list.push({ key: 'openingFrom', label: 'Opened from', value: day(r.openingFrom) });
  if (r.openingTo) list.push({ key: 'openingTo', label: 'Opened until', value: day(r.openingTo) });
  if (r.activeOnly) list.push({ key: 'activeOnly', label: 'Is Active', value: 'Yes' });
  for (const y of r.compYears.filter((year) => props.years.includes(year)))
    list.push({ key: `comp_${String(y)}`, label: `Comp Store ${String(y)}`, value: 'Yes' });
  return list;
});

function remove(key: string): void {
  const empty = emptyRefine();
  if (key.startsWith('comp_')) patch({ compYears: model.value.compYears.filter((y) => `comp_${String(y)}` !== key) });
  else if (
    key === 'storeId' ||
    key === 'storeName' ||
    key === 'country' ||
    key === 'openingFrom' ||
    key === 'openingTo'
  )
    patch({ [key]: empty[key] });
  else if (key === 'activeOnly') patch({ activeOnly: false });
}
</script>

<template>
  <UiFilterBar
    :filters="chips"
    :result-count="resultCount"
    label="Filter the results"
    @remove="remove"
    @clear-all="model = emptyRefine()"
  >
    <div class="sssg-refine">
      <UiFormField label="Store Id">
        <UiInput v-model="storeId" type="search" size="sm" autocomplete="off" />
      </UiFormField>
      <UiFormField label="Store Name">
        <UiInput v-model="storeName" type="search" size="sm" autocomplete="off" />
      </UiFormField>
      <UiFormField label="Country">
        <UiInput v-model="country" type="search" size="sm" autocomplete="off" />
      </UiFormField>
      <UiFormField label="Opened from">
        <UiInput v-model="openingFrom" type="date" size="sm" :max="openingTo || undefined" />
      </UiFormField>
      <UiFormField label="Opened until">
        <UiInput v-model="openingTo" type="date" size="sm" :min="openingFrom || undefined" />
      </UiFormField>
      <fieldset class="sssg-refine__flags">
        <legend class="sssg-refine__legend">Only stores that are</legend>
        <UiCheckbox v-model="activeOnly" label="Active" />
        <UiCheckbox v-for="c in comps" :key="c.year" v-model="c.model.value" :label="`Comp store in ${c.year}`" />
      </fieldset>
    </div>
  </UiFilterBar>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.sssg-refine {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-3) var(--jv-space-4);

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include bp.up(desktop) {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}

.sssg-refine__flags {
  display: flex;
  flex-wrap: wrap;
  grid-column: 1 / -1;
  gap: var(--jv-space-2) var(--jv-space-4);
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.sssg-refine__legend {
  width: 100%;
  margin-bottom: var(--jv-space-1);
  padding: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}
</style>
