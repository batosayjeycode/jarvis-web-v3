// "Filter Used" (legacy `doFilterInfoSalesOperation`): the filters of the search shown below them, as
// label/value pairs. v3 shows the searched filters (legacy read the form as edited since) with readable values.

import { formatDisplayDate } from '@/platform/format/date-presets';
import { BRAND_TYPES, PERIOD_TYPES, VALUE_MODES, VALUE_TYPES, type SodFilters } from './filters';

export interface FilterUsed {
  key: string;
  label: string;
  value: string;
}

const labelOf = <T extends string>(list: readonly { value: T; label: string }[], value: T): string =>
  list.find((o) => o.value === value)?.label ?? value;

export const periodText = (start: string, end: string): string =>
  `${formatDisplayDate(start)} – ${formatDisplayDate(end)}`;

/** Legacy `startCase` for option values such as `offline_store` → "Offline Store". */
export const startCase = (value: string): string =>
  value
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
    .split(/\s+/)
    .map((w) => (w[0] ?? '').toUpperCase() + w.slice(1))
    .join(' ');

export function filtersUsed(f: SodFilters, businessUnitLabel: (code: string) => string): FilterUsed[] {
  const out: FilterUsed[] = [
    { key: 'main', label: 'Main Period (MP)', value: periodText(f.main.start, f.main.end) },
    { key: 'compare', label: 'Compare Period (CP)', value: periodText(f.compare.start, f.compare.end) },
    { key: 'period_type', label: 'Period Type', value: labelOf(PERIOD_TYPES, f.periodType) },
    { key: 'value_type', label: 'Value Type', value: labelOf(VALUE_TYPES, f.valueType) },
    { key: 'value_mode', label: 'Value Mode', value: labelOf(VALUE_MODES, f.valueMode) },
  ];
  if (f.businessUnit)
    out.push({ key: 'business_unit', label: 'Business Unit', value: businessUnitLabel(f.businessUnit) });
  if (f.filterOptions.length) {
    const byCategory = new Map<string, string[]>();
    for (const o of f.filterOptions) byCategory.set(o.category, [...(byCategory.get(o.category) ?? []), o.label]);
    out.push({
      key: 'filter_option',
      label: 'Filter Option',
      value: [...byCategory.entries()].map(([c, labels]) => `${c}: ${labels.join(', ')}`).join('; '),
    });
  }
  if (f.platforms.length)
    out.push({ key: 'platform', label: 'Platform', value: f.platforms.map(startCase).join(', ') });
  if (f.stores.length) out.push({ key: 'store', label: 'Stores', value: f.stores.map((s) => s.store_name).join(', ') });
  if (f.activeIn.length)
    out.push({ key: 'active_in', label: 'Active In', value: f.activeIn.map((a) => a.replace(/_vn$/, '')).join(', ') });
  if (f.orderTypes.length)
    out.push({ key: 'order_type', label: 'Order Type', value: f.orderTypes.map(startCase).join(', ') });
  if (f.brandType) out.push({ key: 'brand_type', label: 'Brand Type', value: labelOf(BRAND_TYPES, f.brandType) });
  if (f.groupPlatform) out.push({ key: 'group_platform', label: 'Group Platform', value: f.groupPlatform });
  return out;
}
