<script setup lang="ts">
// Date-range picker (roadmap P1-UI-06): presets (legacy list, resolved in the country zone), a
// two-month range calendar (Reka RangeCalendar: arrow keys by day, PageUp/PageDown by month) and
// an optional comparison range. Changes are a draft until Apply, like the legacy picker's Validate.
// The model is the API format (`yyyy-MM-dd`); `preset` keeps a relative choice relative.
import { computed, ref, shallowRef, watch } from 'vue';
import { fromDate, parseDate, toCalendarDate, type DateValue } from '@internationalized/date';
import {
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  RangeCalendarCell,
  RangeCalendarCellTrigger,
  RangeCalendarGrid,
  RangeCalendarGridBody,
  RangeCalendarGridHead,
  RangeCalendarGridRow,
  RangeCalendarHeadCell,
  RangeCalendarHeader,
  RangeCalendarHeading,
  RangeCalendarNext,
  RangeCalendarPrev,
  RangeCalendarRoot,
} from 'reka-ui';
import UiIcon from './UiIcon.vue';
import {
  compareRange,
  DATE_PRESETS,
  formatDisplayDate,
  presetToApiRange,
  type CompareMode,
  type DatePresetKey,
} from '@/platform/format/date-presets';
import { useFormField } from './form-field';
import type { DateRangeValue } from './date-range';
import { useUiId } from './composables/useId';

const model = defineModel<DateRangeValue | null>({ default: null });
const preset = defineModel<DatePresetKey | null>('preset', { default: null });
const compare = defineModel<CompareMode | null>('compare', { default: null });
const props = withDefaults(
  defineProps<{
    /** IANA zone the presets resolve in (the active country's). */
    timeZone: string;
    label?: string;
    placeholder?: string;
    presets?: readonly DatePresetKey[];
    /** Show the comparison choice. */
    allowCompare?: boolean;
    min?: string;
    max?: string;
    numberOfMonths?: number;
    disabled?: boolean;
    invalid?: boolean;
    now?: () => Date;
  }>(),
  {
    label: 'Date range',
    placeholder: 'Select dates',
    presets: () => DATE_PRESETS.map((p) => p.key),
    allowCompare: false,
    numberOfMonths: 2,
    disabled: false,
    invalid: false,
    now: () => new Date(),
  },
);

const field = useFormField({ id: useUiId('daterange'), invalid: () => props.invalid, required: () => false });
const open = ref(false);
const presetList = computed(() => DATE_PRESETS.filter((p) => props.presets.includes(p.key)));

const toDate = (s: string | undefined): DateValue | undefined => {
  try {
    return s ? parseDate(s) : undefined;
  } catch {
    return undefined;
  }
};

// Draft state, copied from the model when the popover opens.
const draftStart = shallowRef<DateValue | undefined>();
const draftEnd = shallowRef<DateValue | undefined>();
const draftPreset = ref<DatePresetKey | null>(null);
const draftCompare = ref<CompareMode | null>(null);
const calendar = computed({
  get: () => ({ start: draftStart.value, end: draftEnd.value }),
  set: (range: { start?: DateValue | undefined; end?: DateValue | undefined }) => {
    draftStart.value = range.start;
    draftEnd.value = range.end;
    draftPreset.value = null; // a hand-picked range is exact, not relative
  },
});
// The month shown first; starts at today in the country zone.
const todayInZone = (): DateValue => toCalendarDate(fromDate(props.now(), props.timeZone));
const placeholderMonth = shallowRef<DateValue>(todayInZone());
// Only pass bounds that are set (exactOptionalPropertyTypes: no `undefined` props).
const bounds = computed(() => {
  const out: { minValue?: DateValue; maxValue?: DateValue } = {};
  const lo = toDate(props.min);
  const hi = toDate(props.max);
  if (lo) out.minValue = lo;
  if (hi) out.maxValue = hi;
  return out;
});

watch(open, (isOpen) => {
  if (!isOpen) return;
  draftStart.value = toDate(model.value?.start);
  draftEnd.value = toDate(model.value?.end);
  draftPreset.value = preset.value;
  draftCompare.value = compare.value;
  placeholderMonth.value = draftEnd.value ?? todayInZone();
});

function pickPreset(key: DatePresetKey): void {
  const range = presetToApiRange(key, props.now(), props.timeZone);
  draftStart.value = toDate(range.start_date);
  draftEnd.value = toDate(range.end_date);
  draftPreset.value = key;
  if (draftEnd.value) placeholderMonth.value = draftEnd.value;
}

const canApply = computed(() => !!draftStart.value && !!draftEnd.value);
function apply(): void {
  if (!draftStart.value || !draftEnd.value) return;
  model.value = { start: draftStart.value.toString(), end: draftEnd.value.toString() };
  preset.value = draftPreset.value;
  compare.value = draftCompare.value;
  open.value = false;
}

const presetLabel = (key: DatePresetKey | null): string | undefined => DATE_PRESETS.find((p) => p.key === key)?.label;
const rangeText = (r: { start: string; end: string }): string =>
  r.start === r.end ? formatDisplayDate(r.start) : `${formatDisplayDate(r.start)} – ${formatDisplayDate(r.end)}`;
const summary = computed(() => {
  if (!model.value) return props.placeholder;
  const dates = rangeText(model.value);
  const name = presetLabel(preset.value);
  return name ? `${name} · ${dates}` : dates;
});
const compareText = computed(() => {
  if (!model.value || !compare.value) return '';
  const c = compareRange(model.value.start, model.value.end, compare.value);
  return `vs ${rangeText({ start: c.start_date, end: c.end_date })}`;
});
const draftCompareText = computed(() => {
  if (!draftStart.value || !draftEnd.value || !draftCompare.value) return '';
  const c = compareRange(draftStart.value.toString(), draftEnd.value.toString(), draftCompare.value);
  return rangeText({ start: c.start_date, end: c.end_date });
});
const compareName = useUiId('compare');
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger
      :id="field.id"
      class="jv-input ui-drp__trigger"
      :class="{ 'ui-drp__trigger--placeholder': !model }"
      :disabled="disabled"
      :aria-label="field.labelled ? undefined : label"
      :aria-describedby="field.describedBy.value"
      :aria-invalid="field.invalid.value || undefined"
    >
      <UiIcon name="calendar" />
      <span class="ui-drp__summary">
        {{ summary }}
        <span v-if="compareText" class="ui-drp__compare-text">{{ compareText }}</span>
      </span>
      <UiIcon name="chevron-down" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent side="bottom" align="start" :side-offset="4" class="ui-drp__content" :aria-label="label">
        <div class="ui-drp__body">
          <ul v-if="presetList.length" class="ui-drp__presets" aria-label="Presets">
            <li v-for="p in presetList" :key="p.key">
              <button
                type="button"
                class="ui-drp__preset"
                :aria-pressed="draftPreset === p.key"
                @click="pickPreset(p.key)"
              >
                {{ p.label }}
              </button>
            </li>
          </ul>
          <div class="ui-drp__main">
            <RangeCalendarRoot
              v-slot="{ weekDays, grid }"
              v-model="calendar"
              v-model:placeholder="placeholderMonth"
              :number-of-months="numberOfMonths"
              v-bind="bounds"
              :week-starts-on="1"
              fixed-weeks
              locale="en-GB"
              class="ui-drp__calendar"
            >
              <RangeCalendarHeader class="ui-drp__header">
                <RangeCalendarPrev class="jv-button jv-button--ghost jv-button--sm" aria-label="Previous month">
                  <UiIcon name="chevron-left" />
                </RangeCalendarPrev>
                <RangeCalendarHeading class="ui-drp__heading" />
                <RangeCalendarNext class="jv-button jv-button--ghost jv-button--sm" aria-label="Next month">
                  <UiIcon name="chevron-right" />
                </RangeCalendarNext>
              </RangeCalendarHeader>
              <div class="ui-drp__months">
                <RangeCalendarGrid v-for="month in grid" :key="month.value.toString()" class="ui-drp__grid">
                  <RangeCalendarGridHead>
                    <RangeCalendarGridRow>
                      <RangeCalendarHeadCell v-for="day in weekDays" :key="day" class="ui-drp__weekday">
                        {{ day }}
                      </RangeCalendarHeadCell>
                    </RangeCalendarGridRow>
                  </RangeCalendarGridHead>
                  <RangeCalendarGridBody>
                    <RangeCalendarGridRow v-for="(week, wi) in month.rows" :key="`w${wi}`">
                      <RangeCalendarCell v-for="date in week" :key="date.toString()" :date="date" class="ui-drp__cell">
                        <RangeCalendarCellTrigger :day="date" :month="month.value" class="ui-drp__day" />
                      </RangeCalendarCell>
                    </RangeCalendarGridRow>
                  </RangeCalendarGridBody>
                </RangeCalendarGrid>
              </div>
            </RangeCalendarRoot>
            <fieldset v-if="allowCompare" class="ui-drp__compare">
              <legend>Compare to</legend>
              <label
                ><input v-model="draftCompare" type="radio" :name="compareName" :value="null" /> No comparison</label
              >
              <label
                ><input v-model="draftCompare" type="radio" :name="compareName" value="previous-period" /> Previous
                period</label
              >
              <label
                ><input v-model="draftCompare" type="radio" :name="compareName" value="previous-year" /> Same period
                last year</label
              >
              <p v-if="draftCompareText" class="ui-drp__compare-text">{{ draftCompareText }}</p>
            </fieldset>
          </div>
        </div>
        <div class="ui-drp__footer">
          <span class="ui-drp__draft" aria-live="polite">{{
            draftStart && draftEnd
              ? rangeText({ start: draftStart.toString(), end: draftEnd.toString() })
              : 'Select a start and end date'
          }}</span>
          <button type="button" class="jv-button jv-button--ghost" @click="open = false">Cancel</button>
          <button type="button" class="jv-button jv-button--primary" :disabled="!canApply" @click="apply">Apply</button>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style lang="scss">
@use './date-range-picker';
</style>
