<script setup lang="ts">
// One filter field: a text or number box, an Active / Inactive choice, or a From / To date pair.
import { UiFormField, UiInput, UiSelect, type SelectOption } from '@/ui/primitives';
import { dateFromKey, dateToKey, type FilterField, type FilterValues } from '../model/filters';

const model = defineModel<FilterValues>({ required: true });
defineProps<{ field: FilterField }>();

const ANY = 'any';
const STATUS_OPTIONS: SelectOption[] = [
  { value: ANY, label: 'Any' },
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
];

const valueOf = (key: string): string => model.value[key] ?? '';
function set(key: string, value: string | null): void {
  model.value = { ...model.value, [key]: value === null || value === ANY ? '' : value };
}
</script>

<template>
  <template v-if="field.kind === 'date'">
    <UiFormField :label="`${field.label} From`">
      <UiInput
        type="date"
        size="sm"
        :model-value="valueOf(dateFromKey(field.key))"
        @update:model-value="(v: string) => set(dateFromKey(field.key), v)"
      />
    </UiFormField>
    <UiFormField :label="`${field.label} To`">
      <UiInput
        type="date"
        size="sm"
        :model-value="valueOf(dateToKey(field.key))"
        @update:model-value="(v: string) => set(dateToKey(field.key), v)"
      />
    </UiFormField>
  </template>
  <UiFormField v-else-if="field.kind === 'status'" :label="field.label">
    <UiSelect
      size="sm"
      :options="STATUS_OPTIONS"
      :model-value="valueOf(field.key) || ANY"
      @update:model-value="(v: string | null) => set(field.key, v)"
    />
  </UiFormField>
  <UiFormField v-else :label="field.label">
    <UiInput
      size="sm"
      :type="field.kind === 'number' ? 'number' : 'text'"
      :placeholder="field.kind === 'number' ? 'Exact number' : 'Contains'"
      :model-value="valueOf(field.key)"
      @update:model-value="(v: string) => set(field.key, v)"
    />
  </UiFormField>
</template>
