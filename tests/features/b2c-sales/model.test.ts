// Sales Operation Dashboard model: tabs, filters ↔ URL ↔ request, Filters used, and the Sales Summary math.
import { activeTab, permittedTabs, SALES_TABS } from '@/features/b2c-sales/model/tabs';
import {
  defaultFilters,
  filtersFromQuery,
  filtersToQuery,
  requestParams,
  sameDayLastMonth,
  type SodFilters,
} from '@/features/b2c-sales/model/filters';
import { filtersUsed, startCase } from '@/features/b2c-sales/model/filter-info';
import {
  groupByOptions,
  groupRows,
  parseSummaryRow,
  subtotalOf,
  summaryColumns,
  withRatios,
  type SummaryRow,
} from '@/features/b2c-sales/model/summary';

const DEFAULTS = defaultFilters({ today: '2026-12-31', country: 'id', businessUnit: '', internalBrandOnly: false });
const round = (v: number): number => Math.round(v);

describe('tabs', () => {
  it('shows only the tabs the role may read, and opens Sales Operation Dashboard without a section', () => {
    const tabs = permittedTabs((key) => key !== 'b2c-sociolla.gift-card');
    expect(tabs.map((t) => t.section)).not.toContain('gift-card');
    expect(tabs).toHaveLength(SALES_TABS.length - 1);
    expect(activeTab(tabs, undefined)?.section).toBe('sales-operation-dashboard');
    expect(activeTab(tabs, 'all-order')?.section).toBe('all-order');
    expect(activeTab(tabs, 'gift-card')?.section).toBe('sales-operation-dashboard');
    expect(activeTab([], undefined)).toBeNull();
  });
});

describe('filters', () => {
  it('defaults MP to this month so far and CP to the same span last month', () => {
    expect(DEFAULTS.main).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(DEFAULTS.compare).toEqual({ start: '2026-11-01', end: '2026-11-30' });
    expect(DEFAULTS).toMatchObject({ periodType: 'monthly', valueType: 'gross', valueMode: 'before_discount' });
    expect(DEFAULTS.activeIn).toEqual(['sociolla']);
    expect(sameDayLastMonth('2026-03-31')).toBe('2026-02-28');
    expect(sameDayLastMonth('2026-01-15')).toBe('2025-12-15');
  });

  it('forces internal brands for a role limited to them', () => {
    const f = defaultFilters({ today: '2026-12-31', country: 'id', businessUnit: 'SRI', internalBrandOnly: true });
    expect(f).toMatchObject({ brandType: 'exclusive', businessUnit: 'SRI' });
    expect(filtersFromQuery({ brand_type: '' }, f, true).brandType).toBe('exclusive');
  });

  const full: SodFilters = {
    ...DEFAULTS,
    businessUnit: 'SRI',
    valueType: 'net',
    platforms: ['offline_store'],
    stores: [{ id: 7, id_store: 'm7', store_name: 'Sociolla PIM' }],
    orderTypes: ['regular', 'pre_order'],
    filterOptions: [
      { id: 'brand_12', label: 'Wardah', category: 'Brand' },
      { id: 'default_product_category_9', label: 'Serum', category: 'Default Product Category' },
    ],
    groupPlatform: 'Marketplace',
    brandType: 'non exclusive',
  };

  it('round-trips through the URL with the legacy keys', () => {
    const q = filtersToQuery(full);
    expect(q).toMatchObject({
      section: 'sales-operation-dashboard',
      start_date_new: '2026-12-01',
      end_date_compare_new: '2026-11-30',
      business_unit: 'SRI',
      order_type: ['regular', 'pre_order'],
      platform: JSON.stringify([{ id: 'offline_store', order_platform: 'offline_store' }]),
    });
    expect(filtersFromQuery(q, DEFAULTS)).toEqual(full);
  });

  it('ignores broken URL values', () => {
    const f = filtersFromQuery(
      { start_date_new: 'yesterday', value_type: 'all', platform: '{oops', period_type_new: 'hourly' },
      DEFAULTS,
    );
    expect(f).toEqual(DEFAULTS);
  });

  it('sends the request parameters jarvis-api expects', () => {
    expect(requestParams(full)).toMatchObject({
      start_date: '2026-12-01',
      end_date_compare: '2026-11-30',
      value_type: 'net',
      business_unit: 'SRI',
      platform: ['offline_store'],
      platform_ids: ['offline_store'],
      store: [7],
      store_mongoid: ['m7'],
      brands: ['12'],
      default_product_categories: ['9'],
      brand_type: 'non exclusive',
      group_platform: 'Marketplace',
    });
    expect(requestParams(DEFAULTS)).not.toHaveProperty('business_unit');
  });

  it('lists the filters used with readable labels', () => {
    const used = filtersUsed(full, (c) => (c === 'SRI' ? 'Offline' : c));
    const text = Object.fromEntries(used.map((u) => [u.label, u.value]));
    expect(text).toMatchObject({
      'Business Unit': 'Offline',
      'Filter Option': 'Brand: Wardah; Default Product Category: Serum',
      Platform: 'Offline Store',
      Stores: 'Sociolla PIM',
      'Order Type': 'Regular, Pre Order',
    });
    expect(startCase('non_exclusive brand')).toBe('Non Exclusive Brand');
  });
});

describe('Sales Summary', () => {
  const row = (id: string, cells: Record<string, number | string>): SummaryRow => ({ id, cells });

  it('works out the ratios like legacy', () => {
    const c = withRatios(
      {
        order: 10,
        qty: 25,
        sales: 1000,
        total_paid: 1200,
        net_revenue_mp: 900,
        net_revenue_cp: 600,
        net_revenue_target: 1000,
        qty_net: 20,
      },
      round,
    );
    expect(c).toMatchObject({ net_revenue_growth: 50, net_revenue_ach: 90, aut: 2.5, asp: 40, aov: 120, aur: 45 });
    expect(withRatios({}, round)).toMatchObject({ aov: 0, net_revenue_growth: 0 });
  });

  it('groups rows and adds up a subtotal', () => {
    const rows = [
      row('a', { business_unit: 'SBI', order: 2, total_paid: 200 }),
      row('b', { business_unit: 'SRI', order: 3, total_paid: 600 }),
      row('c', { business_unit: 'SBI', order: 1, total_paid: 100 }),
    ];
    const grouped = groupRows(rows, ['business_unit'], round);
    expect(grouped.map((g) => [g.cells['business_unit'], g.cells['order'], g.cells['aov']])).toEqual([
      ['SBI', 3, 100],
      ['SRI', 3, 200],
    ]);
    expect(subtotalOf(rows, round)).toMatchObject({ order: 6, total_paid: 900, aov: 150 });
    expect(groupRows(rows, [], round)).toEqual(rows);
  });

  it('parses text and amounts from the API row', () => {
    const r = parseSummaryRow(
      { order_source: 'shopee', order: '12', sales: '1500.5', store_clustering: null },
      3,
      null,
    );
    expect(r.cells['order_source']).toBe('shopee');
    expect(r.cells['order']).toBe(12);
    expect(r.cells['sales']).toBe(1500.5);
  });

  it('offers store groupings and store columns only for an offline business unit', () => {
    expect(groupByOptions(false).map((o) => o.value)).toEqual(['business_unit', 'order_source']);
    expect(groupByOptions(true).length).toBeGreaterThan(2);
    const ctx = { online: false, groupBy: [], mainPeriod: 'MP', comparePeriod: 'CP' };
    const online = summaryColumns({ ...ctx, offline: false }).map((c) => c.key);
    const offline = summaryColumns({ ...ctx, offline: true }).map((c) => c.key);
    expect(online[0]).toBe('order_source');
    expect(offline[0]).toBe('offlinestore_store_alias');
    expect(offline).toContain('nmv_sqm');
    expect(online).not.toContain('nmv_sqm');
    expect(summaryColumns({ ...ctx, offline: false, groupBy: ['business_unit'] })[0]?.key).toBe('business_unit');
  });
});
