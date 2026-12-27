// Permission checks — legacy parity (spec 02 §2–3, fixture rbac.has-access.json).

/** `session.role_permission` from GET /auth/me: `{ [roleKey]: { [action]: "1" | "0" | … } }`. */
export type RolePermissions = Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>>;

export interface PermissionSession {
  readonly role_permission?: RolePermissions | null;
}

export type PermissionPair = readonly [roleKey: string, action: string];

/** Raw value; used for CSV grants such as the business-unit data visibility. */
export function permissionValue(
  session: PermissionSession | null | undefined,
  roleKey: string,
  action: string,
): unknown {
  return session?.role_permission?.[roleKey]?.[action];
}

/**
 * Strings go through `Boolean(Number(v))`, so "1"/"2" are true and "0", "", "true" and CSV values
 * are false; non-strings through `Boolean(v)`.
 */
export function hasAccess(
  session: PermissionSession | null | undefined,
  roleKey: string | null | undefined,
  action: string | null | undefined,
): boolean {
  if (!roleKey || !action || !session) return false;
  const value = permissionValue(session, roleKey, action);
  return typeof value === 'string' ? Boolean(Number(value)) : Boolean(value);
}

/** Any-of. An empty list is false (legacy `hasAccessOns(true)` returned true: decision D-01). */
export const hasAccessAny = (
  session: PermissionSession | null | undefined,
  pairs: readonly PermissionPair[],
): boolean => pairs.some(([roleKey, action]) => hasAccess(session, roleKey, action));

/** All-of. An empty list is false (D-01). */
export const hasAccessAll = (
  session: PermissionSession | null | undefined,
  pairs: readonly PermissionPair[],
): boolean => pairs.length > 0 && pairs.every(([roleKey, action]) => hasAccess(session, roleKey, action));

/** A menu `roleKey` entry, "key:action". Anything without exactly one ':' is false. */
export function hasRoleKeyAccess(session: PermissionSession | null | undefined, entry: string): boolean {
  const parts = entry.split(':');
  return parts.length === 2 && hasAccess(session, parts[0], parts[1]);
}

export const hasAnyRoleKey = (session: PermissionSession | null | undefined, entries: readonly string[]): boolean =>
  entries.some((entry) => hasRoleKeyAccess(session, entry));
