import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  hasAppliedSearch,
  requestParams,
  shiftDays,
} from '@/features/contribution-dashboard/model/filters';
import { activeTab, CONTRIBUTION_TABS, permittedTabs } from '@/features/contribution-dashboard/model/tabs';

const [category, brand] = CONTRIBUTION_TABS as unknown as [
  (typeof CONTRIBUTION_TABS)[number],
  (typeof CONTRIBUTION_TABS)[number],
];

describe('tabs', () => {
  it('shows only readable tabs and falls back to the first one', () => {
    const onlyBrand = permittedTabs((k) => k.endsWith('-brand'));
    expect(onlyBrand.map((t) => t.section)).toEqual(['brand']);
    expect(activeTab(onlyBrand, 'category')?.section).toBe('brand');
    expect(activeTab(CONTRIBUTION_TABS, undefined)?.section).toBe('category');
    expect(activeTab(CONTRIBUTION_TABS, 'brand')?.section).toBe('brand');
    expect(activeTab([], 'brand')).toBeUndefined();
  });
});

describe('defaults (legacy getDefaultFilter + listFilter)', () => {
  it('8-day window to today, gross, before discount, Top 20 / 30', () => {
    expect(defaultFilters(category, '2026-12-26')).toEqual({
      start: '2026-12-19',
      end: '2026-12-26',
      valueType: 'gross',
      valueMode: 'before_discount',
      top: 20,
      stores: [],
      categories: [],
      brands: [],
    });
    expect(defaultFilters(brand, '2026-03-03').start).toBe('2026-02-24');
    expect(defaultFilters(brand, '2026-03-03').top).toBe(30);
  });

  it('shiftDays crosses months and years', () => {
    expect(shiftDays('2026-01-03', -7)).toBe('2025-12-27');
    expect(shiftDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('URL (legacy format, both directions)', () => {
  const defaults = defaultFilters(category, '2026-12-26');

  it('round-trips a full search', () => {
    const filters = {
      ...defaults,
      start: '2026-12-01',
      end: '2026-12-10',
      valueType: 'net' as const,
      valueMode: 'after_discount' as const,
      top: 15,
      stores: [{ id: 7, id_store: 'abc', store_name: 'Sociolla PIM (PIM)' }],
      categories: ['Skin Care', "Men's"],
    };
    const query = filtersToQuery(filters, category);
    expect(query).toEqual({
      section: 'category',
      start_date: '2026-12-01',
      end_date: '2026-12-10',
      value_type: 'net',
      value_mode: 'after_discount',
      top: '15',
      stores: '[{"id":7,"id_store":"abc","store_name":"Sociolla PIM (PIM)"}]',
      categories: '["Skin Care","Men\'s"]',
    });
    expect(hasAppliedSearch(query)).toBe(true);
    expect(filtersFromQuery(query, defaults)).toEqual(filters);
  });

  it('reads a legacy URL with full store and brand objects', () => {
    const legacy = {
      section: 'brand',
      start_date: '2026-11-01',
      end_date: '2026-11-30',
      value_type: 'gross',
      stores: JSON.stringify([{ id: 1, id_store: 'm1', store_name: 'A (A)', store_address: 'x', is_active: true }]),
      brands: JSON.stringify([{ id: 9, brand: 'Wardah', id_brand: 'b9' }]),
      t: '1766700000000',
    };
    const f = filtersFromQuery(legacy, defaultFilters(brand, '2026-12-26'));
    expect(f.stores).toEqual([{ id: 1, id_store: 'm1', store_name: 'A (A)' }]);
    expect(f.brands).toEqual([{ id: 9, brand: 'Wardah' }]);
    expect(f.top).toBe(30); // no top in the URL → tab default, like legacy
    expect(f.valueMode).toBe('before_discount');
  });

  it('a non-JSON list value becomes one item; junk falls back to defaults', () => {
    const f = filtersFromQuery(
      { categories: 'Skin Care', start_date: 'yesterday', value_type: 'bogus', top: 'abc' },
      defaults,
    );
    expect(f.categories).toEqual(['Skin Care']);
    expect(f.start).toBe(defaults.start);
    expect(f.valueType).toBe('gross');
    expect(f.top).toBeNull();
    expect(hasAppliedSearch({ start_date: 'yesterday' })).toBe(false);
  });

  it('leaves out empty values and the other tab’s keywords', () => {
    const q = filtersToQuery(
      { ...defaults, top: null, valueMode: '', categories: ['x'], brands: [{ id: 1, brand: 'B' }] },
      brand,
    );
    expect(q).toEqual({
      section: 'brand',
      start_date: defaults.start,
      end_date: defaults.end,
      value_type: 'gross',
      brands: '[{"id":1,"brand":"B"}]',
    });
  });
});

describe('request params (legacy getFinalParam)', () => {
  const defaults = defaultFilters(category, '2026-12-26');

  it('category: keywords from categories, stores as id_store, Top as limit, skip 0', () => {
    expect(
      requestParams(
        { ...defaults, categories: ['Skin Care'], stores: [{ id: 1, id_store: 'm1', store_name: 'A' }] },
        category,
      ),
    ).toEqual({
      start_date: '2026-12-19',
      end_date: '2026-12-26',
      value_type: 'gross',
      value_mode: 'before_discount',
      stores: ['m1'],
      keywords: ['Skin Care'],
      tab: 'top-categories',
      limit: 20,
      skip: 0,
    });
  });

  it('brand: keywords are brand names; empty lists are not sent; Top 0 → limit 10', () => {
    expect(
      requestParams({ ...defaults, top: 0, brands: [{ id: 1, brand: 'Wardah' }], categories: ['ignored'] }, brand),
    ).toEqual({
      start_date: '2026-12-19',
      end_date: '2026-12-26',
      value_type: 'gross',
      value_mode: 'before_discount',
      keywords: ['Wardah'],
      tab: 'top-brands',
      limit: 10,
      skip: 0,
    });
  });
});
