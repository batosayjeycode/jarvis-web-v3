// Filters and the URL (legacy keys): `menu_name`, `role_name`, `role_desc`, and one key per permission column
// (`<key>.<action>` = 1 granted / -1 not granted). Search writes them; the URL only refills the form (ADR-014).
// Sorting and paging are local (ADR-015), so legacy's `sort`, `skip` and `limit` are ignored.

import type { Menu } from './menu';

export type Grant = 1 | -1;

export interface RoleFilters {
  roleName: string;
  roleDesc: string;
  /** Column id → wanted value; absent = any. */
  grants: Record<string, Grant>;
}

export const emptyFilters = (): RoleFilters => ({ roleName: '', roleDesc: '', grants: {} });

type Query = Readonly<Record<string, unknown>>;
const str = (v: unknown): string => {
  const f = Array.isArray(v) ? (v as unknown[])[0] : v;
  return typeof f === 'string' ? f : '';
};

export function filtersFromQuery(query: Query, menu: Menu): RoleFilters {
  const grants: Record<string, Grant> = {};
  for (const c of menu.columns) {
    const v = str(query[c.id]);
    if (v === '1') grants[c.id] = 1;
    else if (v === '-1') grants[c.id] = -1;
  }
  return { roleName: str(query.role_name).trim(), roleDesc: str(query.role_desc).trim(), grants };
}

export function filtersToQuery(menu: Menu, f: RoleFilters): Record<string, string> {
  const q: Record<string, string> = { menu_name: menu.name };
  if (f.roleName.trim()) q.role_name = f.roleName.trim();
  if (f.roleDesc.trim()) q.role_desc = f.roleDesc.trim();
  for (const c of menu.columns) {
    const g = f.grants[c.id];
    if (g) q[c.id] = String(g);
  }
  return q;
}

/** Same filters, ignoring surrounding spaces. */
export const sameFilters = (a: RoleFilters, b: RoleFilters): boolean =>
  a.roleName.trim() === b.roleName.trim() &&
  a.roleDesc.trim() === b.roleDesc.trim() &&
  JSON.stringify(Object.entries(a.grants).sort()) === JSON.stringify(Object.entries(b.grants).sort());

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Legacy viewtable filter: names and descriptions match any part, case ignored; grants as 1 / -1. */
export function filterOf(menu: Menu, f: RoleFilters): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  const like = (text: string) => ({ $options: 'i', $regex: escapeRegExp(text.trim()).toLowerCase() });
  if (f.roleName.trim()) filter.role_name = like(f.roleName);
  if (f.roleDesc.trim()) filter.role_desc = like(f.roleDesc);
  for (const c of menu.columns) {
    const g = f.grants[c.id];
    if (g) filter[c.id] = g;
  }
  return filter;
}

/** GET /user-roles params without paging: the filter as JSON (as legacy axios sent it) and the menu's keys. */
export function listParams(menu: Menu, f: RoleFilters): { filter: string; permission: string[] } {
  return { filter: JSON.stringify(filterOf(menu, f)), permission: Object.keys(menu.permissions) };
}
