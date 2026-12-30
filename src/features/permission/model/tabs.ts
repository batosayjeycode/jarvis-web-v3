// The tabs of General Config > Permission (legacy general-config/permission.vue). The URL keeps legacy's
// `section`: none for User, the others by name. Each tab shows only with read access to its permission key.

export type PermissionTabKey = 'user' | 'user-role' | 'user-logs' | 'password-policy-config';

export interface PermissionTab {
  key: PermissionTabKey;
  label: string;
  /** Legacy `section`; '' for User. */
  section: string;
  /** Permission key under `general-config.`. */
  roleKey: string;
  /** Legacy Config Permission page key (user-role-permission-menu `menu_name`). */
  menuName: string;
  /** Legacy Add New page; only on User and User Role. */
  addNew?: string;
  /** Rebuilt in v3; the others link to the current Jarvis. */
  rebuilt: boolean;
}

export const PERMISSION_TABS: readonly PermissionTab[] = [
  {
    key: 'user',
    label: 'User',
    section: '',
    roleKey: 'general-config.users',
    menuName: 'config_user_page',
    addNew: '/general-config/user/update',
    rebuilt: true,
  },
  {
    key: 'user-role',
    label: 'User Role',
    section: 'user-role',
    roleKey: 'general-config.user-roles',
    menuName: 'config_user_role',
    addNew: '/general-config/user-role/update',
    rebuilt: true,
  },
  {
    key: 'user-logs',
    label: 'User Logs',
    section: 'user-logs',
    roleKey: 'general-config.user-logs',
    menuName: 'config_user_logs',
    rebuilt: false,
  },
  {
    key: 'password-policy-config',
    label: 'Password Policy Config',
    section: 'password-policy-config',
    roleKey: 'general-config.password-policy-configuration',
    menuName: 'config_permission_password_policy_configuration',
    rebuilt: false,
  },
];

/** The tabs the user may open, in legacy order (legacy also hides a sixth, "User Logs Chart"). */
export const permittedTabs = (can: (roleKey: string, action: string) => boolean): PermissionTab[] =>
  PERMISSION_TABS.filter((t) => can(t.roleKey, 'read'));

/**
 * The tab a `section` opens: no section is User (legacy). A section the user may not open, or one legacy does
 * not know, opens the first permitted tab, so the page never shows a tab without access.
 */
export function activeTab(tabs: readonly PermissionTab[], section: unknown): PermissionTab | null {
  const wanted = typeof section === 'string' ? section : '';
  return tabs.find((t) => t.section === wanted) ?? tabs[0] ?? null;
}

export const configPermissionLink = (tab: PermissionTab): string =>
  `/general-config/user-role-permission-menu?menu_name=${tab.menuName}`;
