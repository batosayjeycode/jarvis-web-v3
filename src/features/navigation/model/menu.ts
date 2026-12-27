// Sidebar and shortcut menus — legacy parity with `setMenus` and the root `menus` computed
// (spec 02 §7, fixture rbac.menus.json), computed purely: the definition is never mutated, so the
// legacy leak (a VN pass hiding items from a later ID pass) cannot happen.

import { hasAnyRoleKey, type PermissionSession } from '@/platform/rbac';

export interface MenuAccessEntry {
  readonly name: string;
  readonly section?: string;
  readonly isActive?: boolean;
  readonly roleKey?: readonly string[];
}

export interface MenuNode {
  readonly name: string;
  readonly icon?: string;
  readonly shortcutIcon?: string;
  readonly route?: string;
  readonly show?: boolean;
  readonly visibleCountry?: string;
  readonly roleKey?: readonly string[];
  readonly tabMenu?: readonly MenuAccessEntry[];
  readonly exportListMenu?: readonly MenuAccessEntry[];
  readonly childrens?: readonly MenuNode[];
  /** Legacy `dashboard`: listed as a shortcut tile on the home page. */
  readonly dashboard?: boolean;
}

export interface MenuShortcut {
  name: string;
  route: string;
  icon: string | undefined;
  /** The parent's name (legacy `shorcutName`); null for top-level items. */
  parent: string | null;
  /** The top-level menu it sits under (itself for a top-level item), and that menu's legacy icon. */
  section: string;
  sectionIcon: string | undefined;
  /** Legacy `dashboard` flag: a home page shortcut tile. */
  dashboard: boolean;
}

/** Step A: country visibility. Skipped for id. `visibleCountry` is required outside id. */
function filterByCountry(items: readonly MenuNode[], country: string): MenuNode[] {
  if (country === 'id') return [...items];
  const allowed = (node: MenuNode | undefined): boolean => ['all', country].includes(node?.visibleCountry ?? '');
  const result: MenuNode[] = [];
  for (const menu of items) {
    if (!menu.childrens && !menu.visibleCountry) {
      result.push(menu);
    } else if (menu.childrens?.length && menu.childrens.some(allowed)) {
      const children: MenuNode[] = [];
      for (const child of menu.childrens.filter(allowed)) {
        if (!child.childrens) children.push(child);
        else if (child.childrens.length && child.childrens.some(allowed)) {
          children.push({ ...child, childrens: child.childrens.filter(allowed) });
        }
      }
      if (children.length) result.push({ ...menu, childrens: children });
    }
  }
  return result;
}

const withAccess = (entries: readonly MenuAccessEntry[], session: PermissionSession | null): MenuAccessEntry[] =>
  entries.map((e) => ({ ...e, isActive: Boolean(e.roleKey?.length) && hasAnyRoleKey(session, e.roleKey ?? []) }));

/** Step B: permissions for one child of a group. A child's own roleKey wins over its tabs. */
function evaluateChild(child: MenuNode, session: PermissionSession | null): MenuNode {
  if (child.roleKey?.length) return { ...child, show: hasAnyRoleKey(session, child.roleKey) };
  if (child.tabMenu?.length) {
    const tabMenu = withAccess(child.tabMenu, session);
    return { ...child, tabMenu, show: tabMenu.some((t) => t.isActive) };
  }
  if (child.childrens?.length) {
    const childrens = child.childrens.map((g) => ({
      ...g,
      show: Boolean(g.roleKey?.length) && hasAnyRoleKey(session, g.roleKey ?? []),
    }));
    return { ...child, childrens, show: childrens.some((g) => g.show) };
  }
  if (child.exportListMenu?.length) {
    const exportListMenu = withAccess(child.exportListMenu, session);
    return { ...child, exportListMenu, show: exportListMenu.some((e) => e.isActive) };
  }
  return { ...child, show: true };
}

/** The sidebar tree for a session in a country. */
export function buildSidebar(
  definition: readonly MenuNode[],
  session: PermissionSession | null,
  country: string | null | undefined,
): MenuNode[] {
  const result: MenuNode[] = [];
  for (const menu of filterByCountry(definition, country || 'id')) {
    if (!menu.childrens) {
      result.push(menu);
    } else if (menu.childrens.length) {
      const childrens = menu.childrens.map((c) => evaluateChild(c, session));
      if (childrens.some((c) => c.show)) result.push({ ...menu, childrens, show: true });
    }
  }
  return result;
}

/** Shown leaves, flattened for the shortcut/search list; icons fall back to the parent's. */
export function buildShortcuts(sidebar: readonly MenuNode[]): MenuShortcut[] {
  const out: MenuShortcut[] = [];
  const push = (node: MenuNode, parent: MenuNode | null, top: MenuNode): void => {
    if (node.route && node.show) {
      // Top-level items keep their own icon; nested ones fall back to shortcutIcon, then the parent's.
      const icon = parent ? (node.icon ?? node.shortcutIcon ?? parent.icon) : node.icon;
      out.push({
        name: node.name,
        route: node.route,
        icon,
        parent: parent?.name ?? null,
        section: top.name,
        sectionIcon: top.icon,
        dashboard: node.dashboard === true,
      });
    }
  };
  for (const item of sidebar) {
    if (item.route && item.show) push(item, null, item);
    else if (item.childrens?.length) {
      for (const child of item.childrens) {
        push(child, item, item);
        for (const grandChild of child.childrens ?? []) push(grandChild, child, item);
      }
    }
  }
  return out;
}
