import {
  activeCount,
  emptyValues,
  filterOf,
  invalidReason,
  sameValues,
  valuesFromQuery,
  valuesToQuery,
} from '@/features/permission/model/filters';
import { activeTab, configPermissionLink, permittedTabs, PERMISSION_TABS } from '@/features/permission/model/tabs';
import {
  formatCountryDate,
  ROLE_FILTERS,
  roleCellText,
  sortValue,
  USER_FILTERS,
  userCellText,
  type RoleListRow,
  type UserRow,
} from '@/features/permission/model/rows';
import { parseRole, parseUser, userSortParam, usersSource } from '@/features/permission/api/permission';
import type { HttpClient } from '@/platform/http';

const TZ = 'Asia/Jakarta';

describe('tabs', () => {
  const only =
    (...keys: string[]) =>
    (roleKey: string, action: string) =>
      action === 'read' && keys.includes(roleKey);

  it('shows only the tabs the user may read, in legacy order', () => {
    expect(permittedTabs(() => true).map((t) => t.key)).toEqual([
      'user',
      'user-role',
      'user-logs',
      'password-policy-config',
    ]);
    expect(permittedTabs(only('general-config.user-roles', 'general-config.user-logs')).map((t) => t.key)).toEqual([
      'user-role',
      'user-logs',
    ]);
  });

  it('no section opens User; an unknown or forbidden section opens the first permitted tab', () => {
    const all = permittedTabs(() => true);
    expect(activeTab(all, undefined)?.key).toBe('user');
    expect(activeTab(all, 'user-role')?.key).toBe('user-role');
    expect(activeTab(all, 'user-logs-chart')?.key).toBe('user');
    const roles = permittedTabs(only('general-config.user-roles'));
    expect(activeTab(roles, undefined)?.key).toBe('user-role');
    expect(activeTab([], 'user')).toBeNull();
  });

  it('links each tab to its legacy Config Permission menu', () => {
    expect(PERMISSION_TABS.map(configPermissionLink)).toEqual([
      '/general-config/user-role-permission-menu?menu_name=config_user_page',
      '/general-config/user-role-permission-menu?menu_name=config_user_role',
      '/general-config/user-role-permission-menu?menu_name=config_user_logs',
      '/general-config/user-role-permission-menu?menu_name=config_permission_password_policy_configuration',
    ]);
  });
});

describe('filters', () => {
  it('reads the legacy URL keys, dropping invalid statuses and dates', () => {
    const values = valuesFromQuery(USER_FILTERS, {
      user_name: ' ann ',
      is_active: 'true',
      is_monitored: 'maybe',
      created_at_date_from: '2026-11-01',
      created_at_date_to: 'yesterday',
      sort: '-user_name',
    });
    expect(valuesToQuery(values)).toEqual({ user_name: 'ann', is_active: 'true', created_at_date_from: '2026-11-01' });
    expect(activeCount(values)).toBe(3);
    expect(Object.keys(emptyValues(USER_FILTERS))).toContain('created_at_date_to');
  });

  it('builds the legacy Mongo filter: escaped case-free text, numbers, booleans, a day range in the country zone', () => {
    const values = {
      ...emptyValues(ROLE_FILTERS),
      role_name: 'Ad(min',
      total_user_applied: '0',
      is_monitored: 'false',
      created_at_date_from: '2026-11-01',
      created_at_date_to: '2026-11-02',
      'created_by.name': 'Bo',
    };
    expect(filterOf(ROLE_FILTERS, values, TZ)).toEqual({
      role_name: { $regex: 'ad\\(min', $options: 'i' },
      total_user_applied: 0,
      is_monitored: false,
      created_at: { $gte: '2026-10-31T17:00:00.000Z', $lte: '2026-11-02T16:59:59.999Z' },
      'created_by.name': { $regex: 'bo', $options: 'i' },
    });
    expect(filterOf(ROLE_FILTERS, emptyValues(ROLE_FILTERS), TZ)).toEqual({});
  });

  it('a one-sided date range sends only that bound', () => {
    const values = { ...emptyValues(USER_FILTERS), created_at_date_to: '2026-11-02' };
    expect(filterOf(USER_FILTERS, values, TZ)).toEqual({ created_at: { $lte: '2026-11-02T16:59:59.999Z' } });
  });

  it('rejects a non-whole ID and a reversed date range', () => {
    expect(invalidReason(USER_FILTERS, { ...emptyValues(USER_FILTERS), id: '1.5' })).toBe('ID must be a whole number.');
    expect(
      invalidReason(USER_FILTERS, {
        ...emptyValues(USER_FILTERS),
        created_at_date_from: '2026-11-03',
        created_at_date_to: '2026-11-02',
      }),
    ).toBe('Created At: From must be on or before To.');
    expect(invalidReason(USER_FILTERS, emptyValues(USER_FILTERS))).toBeNull();
  });

  it('compares only the set values', () => {
    expect(sameValues({ a: '', b: 'x' }, { b: 'x' })).toBe(true);
    expect(sameValues({ b: 'x' }, { b: 'y' })).toBe(false);
  });
});

describe('rows', () => {
  it('parses users: the Mongo id is the row key, "NULL" pictures are empty, names come from created_by/updated_by', () => {
    expect(
      parseUser({
        _id: 'u1',
        id: 7,
        user_profile_picture: 'NULL',
        user_name: 'Ann',
        user_email: 'ann@example.com',
        created_by: { name: 'Bo' },
        updated_by: null,
        is_active: true,
        created_at: '2026-11-01T03:00:00.000Z',
      }),
    ).toMatchObject({
      id: 'u1',
      seq: 7,
      picture: '',
      created_by: 'Bo',
      updated_by: '',
      is_active: true,
      role_name: '',
    });
    expect(parseUser({ id: 7 })).toBeNull();
  });

  it('parses roles with counts defaulting to 0', () => {
    expect(parseRole({ _id: 'r1', id: '3', role_name: 'Admin', total_user_applied: '2' })).toMatchObject({
      id: 'r1',
      seq: 3,
      total_user_applied: 2,
      user_applied: 0,
      is_monitored: null,
    });
  });

  const user: UserRow = {
    id: 'u1',
    seq: 7,
    picture: '',
    user_name: 'Ann',
    user_email: 'ann@example.com',
    role_name: 'Admin',
    role_desc: '',
    created_by: 'Bo',
    updated_by: '',
    is_active: false,
    is_monitored: true,
    created_at: '2026-11-01T03:00:00.000Z',
  };

  it('formats cells like legacy (country date, Active / Inactive)', () => {
    expect(userCellText(user, 'created_at', TZ)).toBe('01/Nov/2026 10:00:00');
    expect(userCellText(user, 'is_active', TZ)).toBe('Inactive');
    expect(userCellText(user, 'is_monitored', TZ)).toBe('Active');
    expect(userCellText(user, 'seq', TZ)).toBe('7');
    expect(userCellText(user, 'action', TZ)).toBe('');
    expect(formatCountryDate('not a date', TZ)).toBe('');
    const role = { ...user, total_user_applied: 1234, user_applied: 0 } as unknown as RoleListRow;
    expect(roleCellText(role, 'total_user_applied', TZ)).toBe('1,234');
  });

  it('sorts dates by time and booleans as numbers', () => {
    expect(sortValue(user, 'created_at')).toBe(Date.parse(user.created_at));
    expect(sortValue(user, 'is_active')).toBe(0);
    expect(sortValue(user, 'seq')).toBe(7);
  });
});

describe('user sorting on the server', () => {
  it('sends the column then _id in the same direction; _id alone by default', () => {
    expect(userSortParam(null)).toBe('_id');
    expect(userSortParam({ key: 'user_name', direction: 'asc' })).toBe('user_name,_id');
    expect(userSortParam({ key: 'created_by', direction: 'desc' })).toBe('-created_by.name,-_id');
    expect(userSortParam({ key: 'seq', direction: 'desc' })).toBe('-id,-_id');
  });

  it('declares every data column server-sortable, never the avatar or action', () => {
    const source = usersSource({} as unknown as HttpClient, '{}');
    const can = (key: string) => source.canSortOnServer?.({ key, direction: 'asc' });
    expect(['seq', 'user_name', 'created_at', 'is_active', 'updated_by'].every(can)).toBe(true);
    expect(can('picture')).toBe(false);
    expect(can('action')).toBe(false);
  });
});
