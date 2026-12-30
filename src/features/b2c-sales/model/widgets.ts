// Widget switches (legacy `settings` quick settings): which widgets the tab shows. Every widget is on unless the
// URL lists the active ones in `arr_active_toggle` (legacy key, repeated). Hidden widgets are not loaded.

export interface Widget {
  key: string;
  alias: string;
  name: string;
}

export const WIDGETS: readonly Widget[] = [
  { key: 'sales_summary', alias: 'SS', name: 'Sales Summary' },
  { key: 'order_count', alias: 'OC', name: 'Order Count' },
  { key: 'nmv', alias: 'NMV', name: 'Net Merchandise Value' },
  { key: 'aut', alias: 'AUT', name: 'Average Unit Transaction' },
  { key: 'aov', alias: 'AOV', name: 'Average Order Value' },
  { key: 'ovd', alias: 'OVD', name: 'Order Value Distribution' },
  { key: 'aur', alias: 'AUR', name: 'Average Unit Revenue' },
  { key: 'net_revenue_growth_achievement', alias: 'NRGA', name: 'Net Revenue Growth and Achievement' },
  { key: 'sales_contribution', alias: 'SC', name: 'Sales Contribution' },
  { key: 'top_sales', alias: 'TS', name: 'Top Sales' },
  { key: 'footfall', alias: 'FF', name: 'Footfall' },
  { key: 'nps', alias: 'NPS', name: 'Net Promotor Score' },
  { key: 'customer_satisfaction', alias: 'CS', name: 'Customer Satisfaction' },
];
const KEYS = new Set(WIDGETS.map((w) => w.key));

/** The period chart metric → its widget key. */
export const PERIOD_WIDGET: Record<string, string> = {
  order: 'order_count',
  nmv: 'nmv',
  aut: 'aut',
  aov: 'aov',
  aur: 'aur',
};

/** Active widget keys from the URL; every widget when the key is missing or lists none we know. */
export function activeFromQuery(value: unknown): Set<string> {
  const list = (Array.isArray(value) ? (value as unknown[]) : [value]).filter(
    (v): v is string => typeof v === 'string' && KEYS.has(v),
  );
  return new Set(list.length ? list : KEYS);
}

/** Active keys → the URL value; undefined when every widget is on (legacy leaves the key out then). */
export function activeToQuery(active: ReadonlySet<string>): string[] | undefined {
  const list = WIDGETS.map((w) => w.key).filter((k) => active.has(k));
  return list.length === WIDGETS.length ? undefined : list;
}
