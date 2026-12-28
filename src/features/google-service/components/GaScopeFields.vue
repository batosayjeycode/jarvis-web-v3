<script setup lang="ts">
// Period and Property, the scope every Google Service report shares (legacy c-date-picker + ga-data-filter).
// Editing them never requests a report (ADR-014). The property list loads once; until then Property shows
// the URL's property, or nothing.
import { computed } from 'vue';
import { UiDateRangePicker, UiFormField, UiSelect, type DateRangeValue, type SelectOption } from '@/ui/primitives';
import type { GaProperty, GaScope } from '../model/filters';

const model = defineModel<GaScope>({ required: true });
const props = defineProps<{
  timeZone: string;
  properties: readonly GaProperty[];
  propertiesLoading: boolean;
}>();

const period = computed<DateRangeValue | null>({
  get: () => ({ start: model.value.start, end: model.value.end }),
  set: (v) => {
    if (v) model.value = { ...model.value, start: v.start, end: v.end };
  },
});

const options = computed<SelectOption[]>(() => {
  const list = props.properties.map((p) => ({ value: p.id, label: p.name }));
  const current = model.value.property;
  // A property from the URL that is not in the list (yet) still shows its name.
  return current && !list.some((o) => o.value === current.id)
    ? [{ value: current.id, label: current.name }, ...list]
    : list;
});

const propertyId = computed<string | null>({
  get: () => model.value.property?.id ?? null,
  set: (id) => {
    const found = props.properties.find((p) => p.id === id);
    if (found) model.value = { ...model.value, property: { ...found } };
  },
});
</script>

<template>
  <UiFormField label="Period">
    <UiDateRangePicker v-model="period" :time-zone="timeZone" label="Period" />
  </UiFormField>
  <UiFormField label="Property" v-bind="propertiesLoading ? { hint: 'Loading properties…' } : {}">
    <UiSelect
      v-model="propertyId"
      :options="options"
      :disabled="propertiesLoading && options.length === 0"
      placeholder="Select a property"
    />
  </UiFormField>
</template>
