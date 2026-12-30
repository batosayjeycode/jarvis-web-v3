<script setup lang="ts">
// Date-range picker (roadmap P1-UI-06): presets (legacy list, resolved in the country zone), a
// two-month range calendar (Reka RangeCalendar: arrow keys by day, PageUp/PageDown by month) and
// an optional comparison range. Changes are a draft until Apply, like the legacy picker's Validate.
// The model is the API format (`yyyy-MM-dd`); `preset` keeps a relative choice relative. With `withTime`, an
// hour and a minute for each end sit under the calendar and are applied with the dates (`startTime`/`endTime`).
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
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
import UiSelect, { type SelectOption } from './UiSelect.vue';
import { isolateFormField, useFormField } from './form-field';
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
    /** Also pick a time of day for each end. */
    withTime?: boolean;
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
    withTime: false,
  },
);

// Phones show one month (two would stack far below their titles); tablets and up show `numberOfMonths`.
const TABLET_QUERY = '(min-width: 768px)'; // breakpoints.scss `tablet`
const tabletList = typeof window.matchMedia === 'function' ? window.matchMedia(TABLET_QUERY) : null;
const isTablet = ref(tabletList?.matches ?? true);
const onTabletChange = (e: MediaQueryListEvent): void => {
  isTablet.value = e.matches;
};
tabletList?.addEventListener('change', onTabletChange);
onBeforeUnmount(() => tabletList?.removeEventListener('change', onTabletChange));
const monthsShown = computed(() => (isTablet.value ? props.numberOfMonths : 1));

const field = useFormField({ id: useUiId('daterange'), invalid: () => props.invalid, required: () => false });
isolateFormField(); // the field's label names the trigger, not the time selects inside
const open = ref(false);
const presetList = computed(() => DATE_PRESETS.filter((p) => props.presets.includes(p.key)));
// Presets in groups (days, weeks, months, quarters, years) so 17 of them scan quickly; a group with none of the
// allowed presets is left out. A preset in no group lands in "Other".
const PRESET_GROUPS: readonly { label: string; keys: readonly DatePresetKey[] }[] = [
  { label: 'Days', keys: ['yesterday', 'last7Days', 'last30Days'] },
  { label: 'Weeks', keys: ['thisWeek', 'lastWeek'] },
  { label: 'Months', keys: ['thisMonth', 'lastMonth', 'mtd', 'mtdOfLastMonth', 'mtdOfLastYear'] },
  { label: 'Quarters', keys: ['thisQuarter', 'lastQuarter'] },
  { label: 'Years', keys: ['thisYear', 'lastYear', 'ytd', 'ytdOfLastYear', 'allTime'] },
];
const presetGroups = computed(() => {
  const byKey = new Map(presetList.value.map((p) => [p.key, p]));
  const groups = PRESET_GROUPS.map((g) => ({
    label: g.label,
    items: g.keys.flatMap((k) => {
      const p = byKey.get(k);
      return p ? [p] : [];
    }),
  }));
  const grouped = new Set(PRESET_GROUPS.flatMap((g) => g.keys));
  const rest = presetList.value.filter((p) => !grouped.has(p.key));
  return [...groups, { label: 'Other', items: rest }].filter((g) => g.items.length > 0);
});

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
const DAY_START = '00:00';
const DAY_END = '23:59';
const draftStartTime = ref(DAY_START);
const draftEndTime = ref(DAY_END);
const pad = (n: number): string => String(n).padStart(2, '0');
const HOURS: SelectOption[] = Array.from({ length: 24 }, (_, i) => ({ value: pad(i), label: pad(i) }));
const MINUTES: SelectOption[] = Array.from({ length: 60 }, (_, i) => ({ value: pad(i), label: pad(i) }));
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const validTime = (t: string | undefined, fallback: string): string => (t && TIME.test(t) ? t : fallback);
/** One part (0 hour, 1 minute) of a draft time, as a select model. */
const timePart = (time: typeof draftStartTime, part: 0 | 1) =>
  computed<string | null>({
    get: () => time.value.split(':')[part] ?? '00',
    set: (v) => {
      if (v === null) return;
      const [h = '00', m = '00'] = time.value.split(':');
      time.value = part === 0 ? `${v}:${m}` : `${h}:${v}`;
    },
  });
const startHour = timePart(draftStartTime, 0);
const startMinute = timePart(draftStartTime, 1);
const endHour = timePart(draftEndTime, 0);
const endMinute = timePart(draftEndTime, 1);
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
  draftStartTime.value = validTime(model.value?.startTime, DAY_START);
  draftEndTime.value = validTime(model.value?.endTime, DAY_END);
  placeholderMonth.value = draftEnd.value ?? todayInZone();
});

function pickPreset(key: DatePresetKey): void {
  const range = presetToApiRange(key, props.now(), props.timeZone);
  draftStart.value = toDate(range.start_date);
  draftEnd.value = toDate(range.end_date);
  draftPreset.value = key;
  draftStartTime.value = DAY_START; // a preset covers whole days
  draftEndTime.value = DAY_END;
  if (draftEnd.value) placeholderMonth.value = draftEnd.value;
}

/** With times on one day, the end must not come before the start. */
const timeProblem = computed(() =>
  props.withTime &&
  draftStart.value &&
  draftEnd.value &&
  draftStart.value.compare(draftEnd.value) === 0 &&
  draftEndTime.value < draftStartTime.value
    ? 'On one day, the end time must not be before the start time.'
    : '',
);
const canApply = computed(() => !!draftStart.value && !!draftEnd.value && !timeProblem.value);
function apply(): void {
  if (!draftStart.value || !draftEnd.value || timeProblem.value) return;
  const dates = { start: draftStart.value.toString(), end: draftEnd.value.toString() };
  model.value = props.withTime ? { ...dates, startTime: draftStartTime.value, endTime: draftEndTime.value } : dates;
  preset.value = draftPreset.value;
  compare.value = draftCompare.value;
  open.value = false;
}

const presetLabel = (key: DatePresetKey | null): string | undefined => DATE_PRESETS.find((p) => p.key === key)?.label;
const rangeText = (r: DateRangeValue): string => {
  if (props.withTime) {
    const from = `${formatDisplayDate(r.start)} ${validTime(r.startTime, DAY_START)}`;
    const to = `${formatDisplayDate(r.end)} ${validTime(r.endTime, DAY_END)}`;
    return `${from} – ${to}`;
  }
  return r.start === r.end ? formatDisplayDate(r.start) : `${formatDisplayDate(r.start)} – ${formatDisplayDate(r.end)}`;
};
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

/** Days in the draft range, both ends included. */
const draftDays = computed(() => {
  if (!draftStart.value || !draftEnd.value) return 0;
  return draftEnd.value.compare(draftStart.value) + 1;
});
const monthTitle = (month: DateValue): string =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(month.year, month.month - 1, 1)),
  );

// On open, focus the active preset or the selected day (else today), not whatever button comes first.
const content = ref<{ $el?: Element } | null>(null);
function focusOnOpen(event: Event): void {
  const root = content.value?.$el;
  if (!(root instanceof HTMLElement)) return;
  const target =
    root.querySelector<HTMLElement>('.ui-drp__preset[aria-pressed="true"]') ??
    root.querySelector<HTMLElement>('.ui-drp__day[data-selection-start]:not([data-outside-view])') ??
    root.querySelector<HTMLElement>('.ui-drp__day[data-today]:not([data-outside-view])');
  if (!target) return;
  event.preventDefault();
  target.focus({ preventScroll: true });
}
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
      <PopoverContent
        ref="content"
        side="bottom"
        align="start"
        :side-offset="4"
        class="ui-drp__content"
        :aria-label="label"
        @open-auto-focus="focusOnOpen"
      >
        <div class="ui-drp__body">
          <div v-if="presetGroups.length" class="ui-drp__presets" role="group" aria-label="Presets">
            <div v-for="g in presetGroups" :key="g.label" class="ui-drp__group">
              <p class="ui-drp__group-label" aria-hidden="true">{{ g.label }}</p>
              <ul class="ui-drp__group-list">
                <li v-for="p in g.items" :key="p.key">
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
            </div>
          </div>
          <div class="ui-drp__main">
            <div class="ui-drp__selected">
              <UiIcon name="calendar" :size="16" />
              <span class="ui-drp__selected-label">Selected</span>
              <span class="ui-drp__draft" aria-live="polite">{{
                draftStart && draftEnd
                  ? rangeText({
                      start: draftStart.toString(),
                      end: draftEnd.toString(),
                      startTime: draftStartTime,
                      endTime: draftEndTime,
                    })
                  : 'Pick a start and an end date'
              }}</span>
              <span v-if="draftDays" class="ui-drp__days">{{ draftDays === 1 ? '1 day' : `${draftDays} days` }}</span>
            </div>
            <RangeCalendarRoot
              v-slot="{ weekDays, grid }"
              v-model="calendar"
              v-model:placeholder="placeholderMonth"
              :number-of-months="monthsShown"
              v-bind="bounds"
              :week-starts-on="1"
              fixed-weeks
              locale="en-GB"
              class="ui-drp__calendar"
            >
              <RangeCalendarHeader class="ui-drp__header">
                <RangeCalendarPrev class="ui-drp__nav" aria-label="Previous month">
                  <UiIcon name="chevron-left" />
                </RangeCalendarPrev>
                <!-- Screen readers get Reka's live heading; the eye gets one title per month. -->
                <RangeCalendarHeading class="ui-drp__heading jv-visually-hidden" />
                <div class="ui-drp__titles" aria-hidden="true">
                  <span v-for="month in grid" :key="month.value.toString()" class="ui-drp__title">{{
                    monthTitle(month.value)
                  }}</span>
                </div>
                <RangeCalendarNext class="ui-drp__nav" aria-label="Next month">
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
            <div v-if="withTime" class="ui-drp__times">
              <div class="ui-drp__time" role="group" aria-label="Start time">
                <span class="ui-drp__time-label" aria-hidden="true">Start time</span>
                <UiSelect v-model="startHour" :options="HOURS" size="sm" label="Start hour" />
                <span aria-hidden="true">:</span>
                <UiSelect v-model="startMinute" :options="MINUTES" size="sm" label="Start minute" />
              </div>
              <div class="ui-drp__time" role="group" aria-label="End time">
                <span class="ui-drp__time-label" aria-hidden="true">End time</span>
                <UiSelect v-model="endHour" :options="HOURS" size="sm" label="End hour" />
                <span aria-hidden="true">:</span>
                <UiSelect v-model="endMinute" :options="MINUTES" size="sm" label="End minute" />
              </div>
              <p v-if="timeProblem" class="ui-drp__time-error" role="alert">{{ timeProblem }}</p>
            </div>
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
          <span class="ui-drp__mode">{{ presetLabel(draftPreset) ?? (draftStart ? 'Custom range' : '') }}</span>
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
