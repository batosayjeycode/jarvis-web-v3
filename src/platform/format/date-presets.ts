// Date-range presets — legacy parity (spec 05, fixtures dates.presets.<zone>.json).
//
// Legacy computes presets in the device zone with moment + vue-ctk-date-time-picker. v3 computes
// them in an explicit IANA zone (the active country's, decision D-02) with date-fns + @date-fns/tz.
// For a user whose device zone equals the country zone, results are identical to the fixtures to
// the millisecond. Everything is computed at call time (no module-load "now", no captured quarter).

import { TZDate } from '@date-fns/tz';
import {
  endOfISOWeek,
  endOfMonth,
  endOfQuarter,
  endOfYear,
  format,
  getDaysInMonth,
  setDate,
  startOfISOWeek,
  startOfMonth,
  startOfQuarter,
  startOfYear,
  subDays,
  subMonths,
  subQuarters,
  subWeeks,
  subYears,
} from 'date-fns';

export const DATE_PRESETS = [
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7Days', label: 'Last 7 days' },
  { key: 'last30Days', label: 'Last 30 days' },
  { key: 'thisWeek', label: 'This week' },
  { key: 'lastWeek', label: 'Last week' },
  { key: 'mtd', label: 'MTD' },
  { key: 'mtdOfLastMonth', label: 'MTD of Last Month' },
  { key: 'mtdOfLastYear', label: 'MTD of Last Year' },
  { key: 'thisMonth', label: 'This month' },
  { key: 'lastMonth', label: 'Last month' },
  { key: 'thisQuarter', label: 'This Quarter' },
  { key: 'lastQuarter', label: 'Last Quarter' },
  { key: 'ytd', label: 'YTD' },
  { key: 'ytdOfLastYear', label: 'YTD of Last Year' },
  { key: 'thisYear', label: 'This year' },
  { key: 'lastYear', label: 'Last year' },
  { key: 'allTime', label: 'All Time' },
] as const;

export type DatePresetKey = (typeof DATE_PRESETS)[number]['key'];

export interface DateRange {
  start: TZDate;
  end: TZDate;
}

/** The first date "All Time" covers (legacy `new Date(2015, 0, 1)` in the device zone). */
const ALL_TIME_START = { year: 2015, month: 0, day: 1 } as const;

export function resolveDatePreset(key: DatePresetKey, now: Date, timeZone: string): DateRange {
  const t = new TZDate(now.getTime(), timeZone);
  switch (key) {
    case 'yesterday': {
      const y = subDays(t, 1); // legacy keeps the current time of day for both ends
      return { start: y, end: y };
    }
    case 'last7Days':
      return { start: subDays(t, 7), end: t }; // inclusive: 8 calendar days, like the picker
    case 'last30Days':
      return { start: subDays(t, 30), end: t };
    case 'thisWeek':
      return { start: startOfISOWeek(t), end: endOfISOWeek(t) };
    case 'lastWeek': {
      const w = subWeeks(t, 1);
      return { start: startOfISOWeek(w), end: endOfISOWeek(w) };
    }
    case 'mtd':
      return { start: startOfMonth(t), end: t };
    case 'mtdOfLastMonth': {
      const m = subMonths(t, 1); // clamps 30 Mar → 28 Feb, as moment does
      return { start: startOfMonth(m), end: m };
    }
    case 'mtdOfLastYear': {
      const y = subYears(t, 1);
      return { start: startOfMonth(y), end: y };
    }
    case 'thisMonth':
      return { start: startOfMonth(t), end: endOfMonth(t) };
    case 'lastMonth': {
      const m = subMonths(t, 1);
      return { start: startOfMonth(m), end: endOfMonth(m) };
    }
    case 'thisQuarter':
      return { start: startOfQuarter(t), end: endOfQuarter(t) };
    case 'lastQuarter': {
      const q = subQuarters(t, 1);
      return { start: startOfQuarter(q), end: endOfQuarter(q) };
    }
    case 'ytd':
      return { start: startOfYear(t), end: t };
    case 'ytdOfLastYear': {
      const y = subYears(t, 1);
      return { start: startOfYear(y), end: y };
    }
    case 'thisYear':
      return { start: startOfYear(t), end: endOfYear(t) };
    case 'lastYear': {
      const y = subYears(t, 1);
      return { start: startOfYear(y), end: endOfYear(y) };
    }
    case 'allTime':
      return { start: new TZDate(ALL_TIME_START.year, ALL_TIME_START.month, ALL_TIME_START.day, timeZone), end: t };
  }
}

export interface ApiDateRange {
  start_date: string;
  end_date: string;
}

const ymd = (d: Date): string => format(d, 'yyyy-MM-dd');

/**
 * Saved/personalized filter values (legacy `resolveDatePickerShortcut`): a preset key,
 * `repeatDate|<startDay>-<endDay>` (days of the current month, clamped to its length) or
 * `exactDate|<start>_<end>`. Unknown → null.
 */
export function resolveSavedDateValue(value: string, now: Date, timeZone: string): ApiDateRange | null {
  if (value.startsWith('repeatDate|')) {
    const [startDay, endDay] = (value.split('|')[1] ?? '').split('-');
    if (!startDay || !endDay) return null;
    const t = new TZDate(now.getTime(), timeZone);
    const max = getDaysInMonth(t);
    return {
      start_date: ymd(setDate(t, Math.min(Number(startDay), max))),
      end_date: ymd(setDate(t, Math.min(Number(endDay), max))),
    };
  }
  if (value.startsWith('exactDate|')) {
    const [start, end] = (value.split('|')[1] ?? '').split('_');
    return start && end ? { start_date: start, end_date: end } : null;
  }
  const preset = DATE_PRESETS.find((p) => p.key === value);
  if (!preset) return null;
  const { start, end } = resolveDatePreset(preset.key, now, timeZone);
  return { start_date: ymd(start), end_date: ymd(end) };
}

export type CompareMode = 'previous-period' | 'previous-year';

/**
 * Comparison range for `start`..`end` (inclusive `yyyy-MM-dd` strings): the same number of days
 * immediately before, or the same dates one year earlier (29 Feb → 28 Feb). Calendar maths only,
 * no time zone involved.
 */
export function compareRange(start: string, end: string, mode: CompareMode): ApiDateRange {
  const parse = (s: string): Date => {
    const [y = 0, m = 1, d = 1] = s.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };
  const iso = (d: Date): string => d.toISOString().slice(0, 10);
  const s = parse(start);
  const e = parse(end);
  if (mode === 'previous-period') {
    const days = Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1;
    const prevEnd = new Date(s.getTime() - 86_400_000);
    const prevStart = new Date(prevEnd.getTime() - (days - 1) * 86_400_000);
    return { start_date: iso(prevStart), end_date: iso(prevEnd) };
  }
  const minusYear = (d: Date): Date => {
    const t = new Date(Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), 1));
    const lastDay = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(d.getUTCDate(), lastDay));
    return t;
  };
  return { start_date: iso(minusYear(s)), end_date: iso(minusYear(e)) };
}

/** A preset as the API strings the pages send (`start_date` / `end_date`). */
export function presetToApiRange(key: DatePresetKey, now: Date, timeZone: string): ApiDateRange {
  const { start, end } = resolveDatePreset(key, now, timeZone);
  return { start_date: ymd(start), end_date: ymd(end) };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** `yyyy-MM-dd` → legacy display `DD/MMM/YYYY` (e.g. 05/Dec/2026); other input is returned as is. */
export function formatDisplayDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && month ? `${match[3]}/${month}/${match[1]}` : value;
}

/** Today's date (`yyyy-MM-dd`) in an IANA zone. */
export const todayIn = (timeZone: string, now: Date = new Date()): string => ymd(new TZDate(now.getTime(), timeZone));
