// A menu's permission columns and labels (legacy `tableStructure` / `permissionPageName`).

import { startCase } from '@/platform/format/text';
import { MENU_PERMISSIONS, type MenuPermissions } from './menu-permissions';

/** One checkbox column: one action of one permission key. */
export interface PermissionColumn {
  /** `key.action`, as legacy names the column, the URL filter and the CSV field. */
  id: string;
  key: string;
  action: string;
  /** Header group (the key's last part, e.g. `Keyword Log Trend`). */
  group: string;
  /** Column label (e.g. `Export Data`). */
  label: string;
}

/** DE-12351: menu-specific action names labelled like every other menu's read / export-data. */
const ACTION_LABEL: Readonly<Record<string, string>> = {
  'read-sku-sold-assortment': 'read',
  'export-sku-sold-assortment': 'export data',
};

/** Abbreviations in menu and permission names, kept upper case (`B2c Dashboard` → `B2C Dashboard`). */
const ABBREVIATIONS: Readonly<Record<string, string>> = {
  B2c: 'B2C',
  B2b: 'B2B',
  Sku: 'SKU',
  Oos: 'OOS',
  Kpi: 'KPI',
  Mtd: 'MTD',
  Gwp: 'GWP',
  Pwp: 'PWP',
  Qr: 'QR',
  Nmv: 'NMV',
  Gp: 'GP',
  Pnl: 'PnL',
  Gs: 'GS',
  Po: 'PO',
  Nps: 'NPS',
  Sssg: 'SSSG',
};
const label = (raw: string): string =>
  startCase(raw)
    .split(' ')
    .map((w) => ABBREVIATIONS[w] ?? w)
    .join(' ');

export interface Menu {
  name: string;
  /** e.g. `All Sociolla Search Report`. */
  label: string;
  permissions: MenuPermissions;
  columns: PermissionColumn[];
}

/** The menu for a `menu_name`, or null when it has no permissions to configure (legacy: not found). */
export function menuOf(name: string): Menu | null {
  const permissions = Object.hasOwn(MENU_PERMISSIONS, name) ? MENU_PERMISSIONS[name] : undefined;
  if (!permissions || !Object.keys(permissions).length) return null;
  const columns = Object.entries(permissions).flatMap(([key, actions]) => {
    const group = label(key.split('.').at(-1) ?? key);
    return actions.map((action) => ({
      id: `${key}.${action}`,
      key,
      action,
      group,
      label: label(ACTION_LABEL[action] ?? action),
    }));
  });
  return { name, label: label(name), permissions, columns };
}

/** Header groups: consecutive columns of one key share a group. */
export function columnGroups(columns: readonly PermissionColumn[]): { label: string; span: number }[] {
  const groups: { key: string; label: string; span: number }[] = [];
  for (const c of columns) {
    const last = groups.at(-1);
    if (last?.key === c.key) last.span += 1;
    else groups.push({ key: c.key, label: c.group, span: 1 });
  }
  return groups.map(({ label, span }) => ({ label, span }));
}
