// Sales Contribution and Top Sales models.
import {
  attributeLabel,
  cardsFromQuery,
  cardsToQuery,
  contributionChart,
  contributionPoints,
  elementOf,
} from '@/features/b2c-sales/model/contribution';
import {
  matchTopFilter,
  parseTopRow,
  searchTopOptions,
  topColumns,
  topHeaderGroups,
  topSubtotal,
} from '@/features/b2c-sales/model/top-sales';
import type { SplitRows } from '@/features/b2c-sales/api/sales-operation';

describe('Sales Contribution', () => {
  it('reads and writes the legacy card JSON, ignoring unknown values', () => {
    const cards = [
      { element: 'nmv', split: 'store' as const, pie: false },
      { element: 'order', split: 'main_period' as const, pie: true },
    ];
    expect(cardsFromQuery(cardsToQuery(cards))).toEqual(cards);
    expect(
      cardsFromQuery(JSON.stringify([{ split_element_sales_contribution: 'nope', split_by_sales_contribution: 'x' }])),
    ).toEqual([{ element: 'order', split: 'platform', pie: true }]);
    expect(cardsFromQuery('{bad')).toBeNull();
    expect(cardsFromQuery(undefined)).toBeNull();
  });

  const data: SplitRows = {
    mp: [
      { period: '2026-12', gender: 'female', order: '30' },
      { period: '2026-12', gender: 'male', order: '10' },
    ],
    platform: [{ order_source: 'shopee', net_rev_internal: '5', net_rev_external: '7', nmv: '100' }],
    store: [],
    meta: null,
  };

  it('names points like legacy: attribute (period), or entity, and two per entity for brand type', () => {
    expect(contributionPoints(data, elementOf('order_customer_gender'), 'main_period', 'monthly')).toEqual([
      { name: 'Female (Dec 2026)', value: 30 },
      { name: 'Male (Dec 2026)', value: 10 },
    ]);
    expect(contributionPoints(data, elementOf('net_rev_'), 'platform', 'monthly')).toEqual([
      { name: 'shopee (Internal)', value: 5 },
      { name: 'shopee (External)', value: 7 },
    ]);
    expect(attributeLabel('age', 'between_21_25')).toBe('21–25');
    expect(attributeLabel('hour_distributions', '7')).toBe('07:00');
    expect(attributeLabel('city_name', null)).toBe('Unknown');
  });

  it('draws a pie of the largest 7 slices plus Other, or every point as bars', () => {
    const points = Array.from({ length: 10 }, (_, i) => ({ name: `P${String(i)}`, value: 10 - i }));
    const pie = contributionChart(points, true, 'Total Order Count');
    expect(pie?.kind).toBe('pie');
    expect(pie?.categories).toEqual(['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'Other']);
    expect(pie?.series[0]?.values.at(-1)).toBe(3 + 2 + 1);
    expect(contributionChart(points, false, 'Total')?.categories).toHaveLength(10);
    expect(contributionChart([{ name: 'a', value: 0 }], true, 'T')).toBeNull();
  });
});

describe('Top Sales', () => {
  const rows = [
    parseTopRow(
      {
        brand_name: 'Wardah',
        brand_type: 'Internal Brand',
        qty: '10',
        qty_cp: '5',
        nmv: '100',
        nmv_cp: '50',
        net_revenue: '80',
        net_revenue_cp: '40',
      },
      0,
      null,
    ),
    parseTopRow(
      {
        brand_name: 'Somethinc',
        brand_type: 'External Brand',
        qty: '30',
        qty_cp: '15',
        nmv: '300',
        nmv_cp: '150',
        net_revenue: '120',
        net_revenue_cp: '60',
      },
      1,
      null,
    ),
    parseTopRow({ reference: 'R1', product_name: 'Serum', product_attribute: '30ml', brand: 'Wardah' }, 2, null),
  ];

  it('lays out the label columns per Rank By, then Qty, NMV and Net Revenue', () => {
    expect(
      topColumns('category')
        .map((c) => c.key)
        .slice(0, 3),
    ).toEqual(['default_category', 'qty', 'qty_percent']);
    expect(topColumns('brand')).toHaveLength(2 + 15);
    expect(topHeaderGroups('product')).toEqual([
      { label: '', span: 3 },
      { label: 'Qty', span: 5 },
      { label: 'NMV', span: 5 },
      { label: 'Net Revenue', span: 5 },
    ]);
  });

  it('shows a product variant as code, then name and attribute', () => {
    expect(rows[2]?.variant).toEqual({ code: 'R1', name: 'Serum 30ml' });
  });

  it('works out the Subtotal like legacy: sums, growth from the sums, shares of the grand total', () => {
    const sub = topSubtotal(rows.slice(0, 2), {
      qty: 80,
      qty_cp: 40,
      nmv: 800,
      nmv_cp: 400,
      net_revenue: 400,
      net_revenue_cp: 200,
    });
    expect(sub).toMatchObject({
      qty: 40,
      qty_cp: 20,
      qty_growth: 100,
      qty_percent: 50,
      nmv_percent_cp: 50,
      net_revenue_percent: 50,
    });
    expect(topSubtotal([], null)).toMatchObject({ qty: 0, qty_growth: 0, qty_percent: 0 });
  });

  it('searches the loaded rows (3+ characters) and keeps rows matching every chosen group', () => {
    expect(searchTopOptions(rows, 'brand', 'wa')).toEqual([]);
    expect(searchTopOptions(rows, 'brand', 'bran')).toEqual([
      { value: 'brand_type:Internal Brand', label: 'Internal Brand', group: 'Brand Type' },
      { value: 'brand_type:External Brand', label: 'External Brand', group: 'Brand Type' },
    ]);
    const two = rows.slice(0, 2);
    expect(matchTopFilter(two, ['brand_name:wardah', 'brand_name:Somethinc']).map((r) => r.id)).toEqual(['t0', 't1']);
    expect(matchTopFilter(two, ['brand_name:Wardah', 'brand_type:External Brand'])).toEqual([]);
    expect(matchTopFilter(two, [])).toHaveLength(2);
  });
});
