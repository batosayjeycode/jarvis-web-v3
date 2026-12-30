// Roles as the list answers them, the editable grid (draft) and the bulk save payload.

import type { Menu, PermissionColumn } from './menu';

type Stored = Readonly<Record<string, unknown>>;

export interface RoleRow {
  id: string;
  role_name: string;
  role_desc: string;
  /** The role's stored objects for the menu's keys, every action of each (not only this menu's). */
  permission: Readonly<Record<string, Stored>>;
}

/** Column id → granted. */
export type Grants = Record<string, boolean>;
/** Role id → its grants. */
export type Draft = Record<string, Grants>;

/** Stored values are 1 / '1' when granted (legacy `== '1'`). */
export const isGranted = (v: unknown): boolean => v === 1 || v === '1';

export function grantsOf(row: RoleRow, columns: readonly PermissionColumn[]): Grants {
  return Object.fromEntries(columns.map((c) => [c.id, isGranted(row.permission[c.key]?.[c.action])]));
}

export const draftOf = (rows: readonly RoleRow[], columns: readonly PermissionColumn[]): Draft =>
  Object.fromEntries(rows.map((r) => [r.id, grantsOf(r, columns)]));

/** Roles whose draft differs from what is stored. */
export function changedRoles(rows: readonly RoleRow[], draft: Draft, columns: readonly PermissionColumn[]): RoleRow[] {
  return rows.filter((r) => {
    const stored = grantsOf(r, columns);
    const now = draft[r.id] ?? stored;
    return columns.some((c) => now[c.id] !== stored[c.id]);
  });
}

export interface BulkRole {
  _id: string;
  role_name: string;
  role_desc: string;
  permission: Record<string, Record<string, unknown>>;
}

/**
 * PUT /user-roles/bulk body. The backend replaces each sent key's whole object, so each key carries the role's
 * stored object with only this menu's actions set (1 / 0, as legacy), keeping actions other menus own.
 */
export function bulkPayload(menu: Menu, roles: readonly RoleRow[], draft: Draft): { data: BulkRole[] } {
  return {
    data: roles.map((r) => {
      const permission: Record<string, Record<string, unknown>> = {};
      for (const [key, actions] of Object.entries(menu.permissions)) {
        const next: Record<string, unknown> = { ...(r.permission[key] ?? {}) };
        for (const action of actions) next[action] = draft[r.id]?.[`${key}.${action}`] ? 1 : 0;
        permission[key] = next;
      }
      return { _id: r.id, role_name: r.role_name, role_desc: r.role_desc, permission };
    }),
  };
}

/** Column state over some roles: all granted, none, or mixed. */
export function columnState(draft: Draft, roleIds: readonly string[], columnId: string): 'all' | 'none' | 'some' {
  const values = roleIds.map((id) => Boolean(draft[id]?.[columnId]));
  if (values.length && values.every(Boolean)) return 'all';
  return values.some(Boolean) ? 'some' : 'none';
}
