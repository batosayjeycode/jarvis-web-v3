// The four tabs of Google Service (legacy digital-marketing/google-services.vue). The URL keeps legacy's
// `section`: none for Data Generator (and its own `saved-query` sub-tab), the others by name.

export type GaTabKey = 'data-generator' | 'audience-overview' | 'ecommerce-overview' | 'influencer-performance';

export interface GaTab {
  key: GaTabKey;
  label: string;
  /** Legacy `section`; '' for Data Generator. */
  section: string;
  roleKey: string;
  action: 'generate' | 'read';
  /** Legacy permission-config page key. */
  menuName: string;
}

export const GA_TABS: readonly GaTab[] = [
  {
    key: 'data-generator',
    label: 'Data Generator',
    section: '',
    roleKey: 'digital-marketing.data-generator',
    action: 'generate',
    menuName: 'digital_marketing_gs_data_generator',
  },
  {
    key: 'audience-overview',
    label: 'Audience Overview',
    section: 'audience-overview',
    roleKey: 'digital-marketing.audience-overview',
    action: 'read',
    menuName: 'digital_marketing_gs_audience_overview',
  },
  {
    key: 'ecommerce-overview',
    label: 'Ecommerce Overview',
    section: 'ecommerce-overview',
    roleKey: 'digital-marketing.ecommerce-overview',
    action: 'read',
    menuName: 'digital_marketing_gs_ecommerce_overview',
  },
  {
    key: 'influencer-performance',
    label: 'User Traffic',
    section: 'influencer-performance',
    roleKey: 'digital-marketing.influencer-perf',
    action: 'read',
    menuName: 'digital_marketing_gs_influencer_performance',
  },
];

/** Data Generator's second sub-tab, which legacy also keeps in `section`. */
export const SAVED_QUERY_SECTION = 'saved-query';

/** The tabs the user may open, in legacy order. */
export const permittedTabs = (can: (roleKey: string, action: string) => boolean): GaTab[] =>
  GA_TABS.filter((t) => can(t.roleKey, t.action));

/**
 * The tab a `section` opens. Unknown sections (and `saved-query`) open Data Generator, as legacy; a tab the
 * user may not open falls back to the first one they may.
 */
export function activeTab(tabs: readonly GaTab[], section: unknown): GaTab | undefined {
  const value = typeof section === 'string' ? section : '';
  const known = GA_TABS.find((t) => t.section === value) ?? GA_TABS[0];
  return tabs.find((t) => t.key === known?.key) ?? tabs[0];
}
