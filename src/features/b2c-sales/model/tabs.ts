// The tabs of B2C Sociolla › Sales (legacy b2c-sociolla/sales-new.vue, menus.js). The URL keeps legacy's
// `section`. Only Sales Operation Dashboard is rebuilt; the others open in the current Jarvis.

export interface SalesTab {
  /** Legacy `section`. */
  section: string;
  label: string;
  /** `b2c-sociolla.<roleKey>` needs `read`. */
  roleKey: string;
  /** Legacy permission-config page key. */
  menuName: string;
  rebuilt: boolean;
}

export const SALES_TABS: readonly SalesTab[] = [
  {
    section: 'sales-operation-dashboard',
    label: 'Sales Operation Dashboard',
    roleKey: 'b2c-sociolla.sales-operation-dashboard',
    menuName: 'b2c_sales_operation_dashboard',
    rebuilt: true,
  },
  {
    section: 'summarize-new',
    label: 'Summary',
    roleKey: 'b2c-sociolla.sales-summary',
    menuName: 'b2c_sales_summary',
    rebuilt: false,
  },
  {
    section: 'summarize',
    label: 'Summary (Old)',
    roleKey: 'b2c-sociolla.sales-summary',
    menuName: 'b2c_sales_summary',
    rebuilt: false,
  },
  {
    section: 'per-periode',
    label: 'Per period',
    roleKey: 'b2c-sociolla.sales-period',
    menuName: 'b2c_sales_per_period',
    rebuilt: false,
  },
  {
    section: 'all-order',
    label: 'All Order',
    roleKey: 'b2c-sociolla.all-orders',
    menuName: 'b2c_sales_all_order',
    rebuilt: false,
  },
  {
    section: 'gift-card',
    label: 'Gift Card',
    roleKey: 'b2c-sociolla.gift-card',
    menuName: 'b2c_sales_gift_card',
    rebuilt: false,
  },
  {
    section: 'target-sales',
    label: 'Target Sales (Old)',
    roleKey: 'b2c-sociolla.target-sales',
    menuName: 'b2c_sales_target_sales',
    rebuilt: false,
  },
  {
    section: 'target-sales-new',
    label: 'Sales Target',
    roleKey: 'b2c-sociolla.sales-target',
    menuName: 'b2c_sales_target_sales_new',
    rebuilt: false,
  },
  {
    section: 'monthly-sales-review',
    label: 'Monthly Sales Review',
    roleKey: 'b2c-sociolla.monthly-sales-review',
    menuName: 'b2c_sales_monthly_sales_review',
    rebuilt: false,
  },
];

export const permittedTabs = (can: (roleKey: string, action: string) => boolean): SalesTab[] =>
  SALES_TABS.filter((t) => can(t.roleKey, 'read'));

/**
 * The tab a `section` opens. Legacy: no `section` means Sales Operation Dashboard; a section the user may not
 * see opens the first permitted tab (`redirectToActiveTabsPermission`).
 */
export function activeTab(tabs: readonly SalesTab[], section: unknown): SalesTab | null {
  const wanted = typeof section === 'string' && section ? section : 'sales-operation-dashboard';
  return tabs.find((t) => t.section === wanted) ?? tabs[0] ?? null;
}
