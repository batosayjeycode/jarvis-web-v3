<script setup lang="ts">
// One filter field: a text or number box, an Active / Inactive or fixed choice, a From / To date pair, or a
// date-and-time range in the shared period picker (presets, calendar, start and end time).
import type { DatePresetKey } from '@/platform/format/date-presets';
import {
  UiDateRangePicker,
  UiFormField,
  UiInput,
  UiSelect,
  type DateRangeValue,
  type SelectOption,
} from '@/ui/primitives';
import { dateFromKey, dateToKey, type FilterField, type FilterValues } from '../model/filters';

const model = defineModel<FilterValues>({ required: true });
const props = defineProps<{ field: FilterField; timeZone: string }>();

/** Presets that make sense for a log period (whole days, ending today at the latest). */
const TIME_PRESETS: readonly DatePresetKey[] = [
  'yesterday',
  'last7Days',
  'last30Days',
  'thisWeek',
  'lastWeek',
  'mtd',
  'lastMonth',
];

/** The From / To values (`yyyy-MM-ddTHH:mm`) as the picker's range, or null when either is missing. */
function rangeOf(): DateRangeValue | null {
  const from = valueOf(dateFromKey(props.field.key));
  const to = valueOf(dateToKey(props.field.key));
  if (!from || !to) return null;
  const [start = '', startTime = '00:00'] = from.split('T');
  const [end = '', endTime = '23:59'] = to.split('T');
  return { start, end, startTime, endTime };
}
function setRange(range: DateRangeValue | null): void {
  if (!range) return;
  model.value = {
    ...model.value,
    [dateFromKey(props.field.key)]: `${range.start}T${range.startTime ?? '00:00'}`,
    [dateToKey(props.field.key)]: `${range.end}T${range.endTime ?? '23:59'}`,
  };
}

const ANY = 'any';
const STATUS_OPTIONS: SelectOption[] = [
  { value: ANY, label: 'Any' },
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
];

const valueOf = (key: string): string => model.value[key] ?? '';
const choices = (field: FilterField): SelectOption[] => [
  { value: ANY, label: 'Any' },
  ...(field.options ?? []).map((o) => ({ value: o.value, label: o.label })),
];
function set(key: string, value: string | null): void {
  model.value = { ...model.value, [key]: value === null || value === ANY ? '' : value };
}
</script>

<template>
  <UiFormField
    v-if="field.kind === 'datetime'"
    class="filter-field--wide"
    :label="field.label"
    :required="field.required ?? false"
  >
    <UiDateRangePicker
      :model-value="rangeOf()"
      :time-zone="timeZone"
      :label="field.label"
      :presets="TIME_PRESETS"
      placeholder="Pick a period"
      with-time
      @update:model-value="setRange"
    />
  </UiFormField>
  <template v-else-if="field.kind === 'date'">
    <UiFormField :label="`${field.label} From`" :required="field.required ?? false">
      <UiInput
        type="date"
        size="sm"
        :model-value="valueOf(dateFromKey(field.key))"
        @update:model-value="(v: string) => set(dateFromKey(field.key), v)"
      />
    </UiFormField>
    <UiFormField :label="`${field.label} To`" :required="field.required ?? false">
      <UiInput
        type="date"
        size="sm"
        :model-value="valueOf(dateToKey(field.key))"
        @update:model-value="(v: string) => set(dateToKey(field.key), v)"
      />
    </UiFormField>
  </template>
  <UiFormField v-else-if="field.kind === 'choice'" :label="field.label">
    <UiSelect
      size="sm"
      :options="choices(field)"
      :model-value="valueOf(field.key) || ANY"
      @update:model-value="(v: string | null) => set(field.key, v)"
    />
  </UiFormField>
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
      :placeholder="field.placeholder ?? (field.kind === 'number' ? 'Exact number' : 'Contains')"
      :model-value="valueOf(field.key)"
      @update:model-value="(v: string) => set(field.key, v)"
    />
  </UiFormField>
</template>
