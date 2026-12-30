// Rows, columns and filters of the User and User Role tabs (legacy tableStructureUser / tableStructureUseRole).

import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';
import type { DataColumn } from '@/ui/primitives';
import type { FilterField } from './filters';

export interface UserRow {
  /** Mongo `_id` (row key, Edit link). */
  id: string;
  /** The numeric ID legacy shows. */
  seq: number | null;
  picture: string;
  user_name: string;
  user_email: string;
  role_name: string;
  role_desc: string;
  created_by: string;
  updated_by: string;
  is_active: boolean | null;
  is_monitored: boolean | null;
  created_at: string;
}

export interface RoleListRow {
  /** Mongo `_id` (row key, links, copy and delete). */
  id: string;
  /** The numeric ID legacy shows. */
  seq: number | null;
  role_name: string;
  role_desc: string;
  /** Users with this role, active and inactive. Delete only at 0 (legacy). */
  total_user_applied: number;
  /** Active users with this role. */
  user_applied: number;
  is_monitored: boolean | null;
  created_at: string;
  created_by: string;
  updated_by: string;
}

export const USER_FILTERS: readonly FilterField[] = [
  { key: 'id', label: 'ID', kind: 'number' },
  { key: 'user_name', label: 'User Name', kind: 'text' },
  { key: 'user_email', label: 'User Email', kind: 'text' },
  { key: 'role_name', label: 'Role Name', kind: 'text' },
  { key: 'role_desc', label: 'Role Description', kind: 'text' },
  { key: 'created_by.name', label: 'Created By', kind: 'text' },
  { key: 'updated_by.name', label: 'Last Modified By', kind: 'text' },
  { key: 'is_active', label: 'Active', kind: 'status' },
  { key: 'is_monitored', label: 'Monitored', kind: 'status' },
  { key: 'created_at', label: 'Created At', kind: 'date' },
];

export const ROLE_FILTERS: readonly FilterField[] = [
  { key: 'id', label: 'ID', kind: 'number' },
  { key: 'role_name', label: 'Role Name', kind: 'text' },
  { key: 'role_desc', label: 'Role Description', kind: 'text' },
  { key: 'total_user_applied', label: 'Total User Applied', kind: 'number' },
  { key: 'user_applied', label: 'Active User Applied', kind: 'number' },
  { key: 'is_monitored', label: 'Monitored', kind: 'status' },
  { key: 'created_at', label: 'Created At', kind: 'date' },
  { key: 'created_by.name', label: 'Created By', kind: 'text' },
  { key: 'updated_by.name', label: 'Last Modified By', kind: 'text' },
];

export const USER_COLUMNS: readonly DataColumn[] = [
  { key: 'seq', label: 'ID', sortable: true, align: 'end', width: 64 },
  { key: 'picture', label: 'Avatar', width: 64 },
  { key: 'user_name', label: 'User Name', sortable: true },
  { key: 'user_email', label: 'User Email', sortable: true },
  { key: 'role_name', label: 'Role Name', sortable: true },
  { key: 'role_desc', label: 'Role Description', sortable: true },
  { key: 'created_by', label: 'Created By', sortable: true },
  { key: 'updated_by', label: 'Last Modified By', sortable: true },
  { key: 'is_active', label: 'Active', sortable: true },
  { key: 'is_monitored', label: 'Monitored', sortable: true },
  { key: 'created_at', label: 'Created At', sortable: true },
  { key: 'action', label: 'Action' },
];

export const ROLE_COLUMNS: readonly DataColumn[] = [
  { key: 'seq', label: 'ID', sortable: true, align: 'end', width: 64 },
  { key: 'role_name', label: 'Role Name', sortable: true },
  { key: 'role_desc', label: 'Role Description', sortable: true },
  { key: 'total_user_applied', label: 'Total User Applied', sortable: true, align: 'end' },
  { key: 'user_applied', label: 'Active User Applied', sortable: true, align: 'end' },
  { key: 'is_monitored', label: 'Monitored', sortable: true },
  { key: 'created_at', label: 'Created At', sortable: true },
  { key: 'created_by', label: 'Created By', sortable: true },
  { key: 'updated_by', label: 'Last Modified By', sortable: true },
  { key: 'action', label: 'Action' },
];

/** Legacy `countryDate`: DD/MMM/YYYY HH:mm:ss in the country's time zone; '' when missing or invalid. */
export function formatCountryDate(value: string, timeZone: string): string {
  if (!value) return '';
  const time = Date.parse(value);
  if (Number.isNaN(time)) return '';
  return format(new TZDate(time, timeZone), 'dd/MMM/yyyy HH:mm:ss');
}

export const statusLabel = (value: boolean | null): string => (value === null ? '' : value ? 'Active' : 'Inactive');

const fmt = (n: number): string => n.toLocaleString('en-US');

/** Display text of a cell (also the sort value of text columns). */
export function userCellText(row: UserRow, key: string, timeZone: string): string {
  switch (key) {
    case 'seq':
      return row.seq === null ? '' : String(row.seq);
    case 'is_active':
    case 'is_monitored':
      return statusLabel(row[key]);
    case 'created_at':
      return formatCountryDate(row.created_at, timeZone);
    case 'picture':
    case 'action':
    case 'id':
      return '';
    default: {
      const value = row[key as keyof UserRow];
      return typeof value === 'string' ? value : '';
    }
  }
}

export function roleCellText(row: RoleListRow, key: string, timeZone: string): string {
  switch (key) {
    case 'seq':
      return row.seq === null ? '' : String(row.seq);
    case 'total_user_applied':
    case 'user_applied':
      return fmt(row[key]);
    case 'is_monitored':
      return statusLabel(row.is_monitored);
    case 'created_at':
      return formatCountryDate(row.created_at, timeZone);
    case 'action':
    case 'id':
      return '';
    default: {
      const value = row[key as keyof RoleListRow];
      return typeof value === 'string' ? value : '';
    }
  }
}

/** Sort value: numbers and dates as numbers, the rest as display text. */
export function sortValue(row: UserRow | RoleListRow, key: string): unknown {
  if (key === 'created_at') {
    const t = Date.parse(row.created_at);
    return Number.isNaN(t) ? null : t;
  }
  const value = (row as unknown as Record<string, unknown>)[key];
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value ?? null;
}
