// Route access rules — legacy parity (spec 01 §4.5, spec 02 §5, §6, §8).

import { hasAccessAny, type PermissionPair, type PermissionSession } from './access';

export type RouteQuery = Readonly<Record<string, unknown>>;

/**
 * `meta.permission`: null/absent or [] = any logged-in user; otherwise any-of.
 * v3 runs this only once the session is known (fail-closed, D-01): legacy let every route through
 * until the menus loaded and relied on the post-`me` check.
 */
export function canEnterRoute(
  permission: readonly PermissionPair[] | null | undefined,
  session: PermissionSession | null | undefined,
): boolean {
  return !permission?.length || hasAccessAny(session, permission);
}

/** Retired pages kept reachable only through one tab (spec 01 §4.5). */
const RETIRED_PATHS = ['/b2c-sociolla/sales', '/b2c-sociolla/dashboard', '/sinclair/dashboard'];

export const isRetiredRoute = (path: string, query: RouteQuery): boolean =>
  RETIRED_PATHS.includes(path) && !(path === '/b2c-sociolla/sales' && query['section'] === 'target-sales');

/** The check legacy runs once after `me` for the landing route: `'/404'` or null (stay). */
export function postLoginRedirect(
  route: { path: string; query: RouteQuery; permission?: readonly PermissionPair[] | null },
  session: PermissionSession | null | undefined,
): '/404' | null {
  if (!canEnterRoute(route.permission, session) || isRetiredRoute(route.path, route.query)) return '/404';
  return null;
}

/**
 * legacy `redirectToActiveTabsPermission(tabs)`: when `?section` is not a permitted tab, replace the
 * route with the first tab's section. Parity: every other query key is dropped (decision D-04).
 * `tabs` must already be filtered by permission. Returns null when no redirect is needed.
 */
export function tabRedirect(
  route: { path: string; query: RouteQuery },
  tabs: readonly { readonly section?: string | null; readonly name?: string }[],
): { path: string; query: Record<string, string> } | null {
  if (!tabs.length) return null;
  const current = route.query['section'] ?? '';
  if (tabs.some((t) => t.section === current)) return null;
  const first = tabs[0]?.section;
  return { path: route.path, query: first ? { section: first } : {} };
}
