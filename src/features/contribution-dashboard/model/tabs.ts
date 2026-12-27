// The two tabs of the Contribution Dashboard (legacy `listTab`).

export type ContributionSection = 'category' | 'brand';

export interface ContributionTab {
  section: ContributionSection;
  label: string;
  roleKey: string;
  endpoint: string;
  /** Backend `tab` param. */
  apiTab: 'top-categories' | 'top-brands';
  defaultTop: number;
  /** Legacy permission-config page key. */
  menuName: string;
}

export const CONTRIBUTION_TABS: readonly ContributionTab[] = [
  {
    section: 'category',
    label: 'Category',
    roleKey: 'sinclair.contribution-dashboard-category',
    endpoint: '/v2/sinclair/contribution-dashboard/category',
    apiTab: 'top-categories',
    defaultTop: 20,
    menuName: 'sinclair_contribution_dashboard_category',
  },
  {
    section: 'brand',
    label: 'Brand',
    roleKey: 'sinclair.contribution-dashboard-brand',
    endpoint: '/v2/sinclair/contribution-dashboard/brand',
    apiTab: 'top-brands',
    defaultTop: 30,
    menuName: 'sinclair_contribution_dashboard_brand',
  },
];

/** The tabs the user may read, in legacy order. */
export const permittedTabs = (canRead: (roleKey: string) => boolean): ContributionTab[] =>
  CONTRIBUTION_TABS.filter((t) => canRead(t.roleKey));

/** Active tab from `section`: unknown or forbidden values fall back to the first permitted tab. */
export function activeTab(tabs: readonly ContributionTab[], section: unknown): ContributionTab | undefined {
  return tabs.find((t) => t.section === section) ?? tabs[0];
}
