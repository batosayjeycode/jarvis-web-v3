import { format } from 'date-fns';
import jakarta from '../../fixtures/legacy/dates.presets.Asia_Jakarta.json';
import hcm from '../../fixtures/legacy/dates.presets.Asia_Ho_Chi_Minh.json';
import singapore from '../../fixtures/legacy/dates.presets.Asia_Singapore.json';
import {
  compareRange,
  DATE_PRESETS,
  formatDisplayDate,
  presetToApiRange,
  resolveDatePreset,
  resolveSavedDateValue,
} from '@/platform/format/date-presets';

interface PresetFixture {
  timezone: string;
  instants: {
    now: { local: string; utc: string };
    ctkPicker: Record<string, { label: string; start: string; end: string }>;
    resolveDatePickerShortcut: Record<string, { start_date: string; end_date: string } | null>;
  }[];
}

const fmt = (d: Date): string => format(d, 'yyyy-MM-dd HH:mm:ss.SSS');

describe.each([jakarta, hcm, singapore] as PresetFixture[])('date presets in $timezone match legacy', (fixture) => {
  describe.each(fixture.instants)('now = $now.local', (instant) => {
    const now = new Date(instant.now.utc);

    it('catalogue keys and labels equal the legacy picker shortcuts', () => {
      expect(DATE_PRESETS.map((p) => [p.key, p.label])).toEqual(
        Object.entries(instant.ctkPicker).map(([key, v]) => [key, v.label]),
      );
    });

    it.each(DATE_PRESETS.map((p) => p.key))('%s', (key) => {
      const expected = instant.ctkPicker[key];
      const range = resolveDatePreset(key, now, fixture.timezone);
      expect({ start: fmt(range.start), end: fmt(range.end) }).toEqual({ start: expected?.start, end: expected?.end });
    });

    it.each(Object.keys(instant.resolveDatePickerShortcut))('saved value %s', (value) => {
      expect(resolveSavedDateValue(value, now, fixture.timezone)).toEqual(instant.resolveDatePickerShortcut[value]);
    });
  });
});

describe('compareRange', () => {
  it('previous period is the same length immediately before', () => {
    expect(compareRange('2026-12-01', '2026-12-07', 'previous-period')).toEqual({
      start_date: '2026-11-24',
      end_date: '2026-11-30',
    });
    expect(compareRange('2026-03-01', '2026-03-01', 'previous-period')).toEqual({
      start_date: '2026-02-28',
      end_date: '2026-02-28',
    });
  });

  it('previous year keeps the dates and clamps 29 February', () => {
    expect(compareRange('2026-12-01', '2026-12-25', 'previous-year')).toEqual({
      start_date: '2025-12-01',
      end_date: '2025-12-25',
    });
    expect(compareRange('2028-02-29', '2028-03-01', 'previous-year')).toEqual({
      start_date: '2027-02-28',
      end_date: '2027-03-01',
    });
  });
});

describe('presetToApiRange and formatDisplayDate', () => {
  it('resolves a preset to API strings in the given zone', () => {
    // 2026-12-26 00:30 in Jakarta is still 25 Dec in UTC.
    const now = new Date('2026-12-25T17:30:00Z');
    expect(presetToApiRange('yesterday', now, 'Asia/Jakarta')).toEqual({
      start_date: '2026-12-25',
      end_date: '2026-12-25',
    });
    expect(presetToApiRange('yesterday', now, 'UTC')).toEqual({ start_date: '2026-12-24', end_date: '2026-12-24' });
  });

  it('formats the legacy DD/MMM/YYYY display and passes other input through', () => {
    expect(formatDisplayDate('2026-12-05')).toBe('05/Dec/2026');
    expect(formatDisplayDate('not a date')).toBe('not a date');
  });
});
