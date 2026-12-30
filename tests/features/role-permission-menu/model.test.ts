import { describe, expect, it } from 'vitest';
import { columnGroups, menuOf } from '@/features/role-permission-menu/model/menu';
import { MENU_PERMISSIONS } from '@/features/role-permission-menu/model/menu-permissions';
import {
  emptyFilters,
  filterOf,
  filtersFromQuery,
  filtersToQuery,
  listParams,
  sameFilters,
} from '@/features/role-permission-menu/model/query';
import {
  bulkPayload,
  changedRoles,
  columnState,
  draftOf,
  type RoleRow,
} from '@/features/role-permission-menu/model/roles';

const menu = (name: string) => {
  const m = menuOf(name);
  if (!m) throw new Error(name);
  return m;
};

describe('menus', () => {
  it('every report page that links here has its menu', () => {
    for (const name of [
      'all_sociolla_search_report',
      'soco_dashboard',
      'soco_product',
      'b2c_product_wishlist',
      'sinclair_footfall',
      'sinclair_same_store_sales_growth',
      'sinclair_contribution_dashboard_brand',
    ]) {
      expect(menuOf(name), name).not.toBeNull();
    }
    expect(Object.keys(MENU_PERMISSIONS).length).toBeGreaterThan(100);
  });

  it('unknown or inherited names are not menus', () => {
    expect(menuOf('')).toBeNull();
    expect(menuOf('nope')).toBeNull();
    expect(menuOf('toString')).toBeNull();
  });

  it('columns: key.action ids, labels from the key and the action (legacy DE-12351 names relabelled)', () => {
    expect(menu('soco_dashboard').columns).toEqual([
      {
        id: 'soco.dashboard-widget.read',
        key: 'soco.dashboard-widget',
        action: 'read',
        group: 'Dashboard Widget',
        label: 'Read',
      },
      {
        id: 'soco.dashboard-widget.export-data',
        key: 'soco.dashboard-widget',
        action: 'export-data',
        group: 'Dashboard Widget',
        label: 'Export Data',
      },
    ]);
    expect(menu('b2b_analysis_tool_sku_sold_assortment').columns.map((c) => c.label)).toEqual(['Read', 'Export Data']);
    expect(menu('all_sociolla_search_report').label).toBe('All Sociolla Search Report');
    expect(menu('b2c_analysis_tool_product_kpi_tracker').label).toBe('B2C Analysis Tool Product KPI Tracker');
    expect(menu('inventory_management_slow_moving_sku').columns[0]?.group).toBe('Slow Moving SKU');
  });

  it('header groups span each key', () => {
    expect(columnGroups(menu('b2c_customer_view').columns)).toEqual([
      { label: 'Customer View', span: 2 },
      { label: 'Data Visibility', span: 1 },
    ]);
  });
});

describe('filters', () => {
  const m = menu('soco_review');

  it('round-trip through legacy URL keys', () => {
    const f = {
      roleName: 'admin',
      roleDesc: '',
      grants: { 'soco.review.read': 1 as const, 'soco.review.export-data': -1 as const },
    };
    expect(filtersToQuery(m, f)).toEqual({
      menu_name: 'soco_review',
      role_name: 'admin',
      'soco.review.read': '1',
      'soco.review.export-data': '-1',
    });
    expect(
      filtersFromQuery({ ...filtersToQuery(m, f), sort: '-role_name', skip: '20', 'other.key.read': '1' }, m),
    ).toEqual(f);
    expect(filtersFromQuery({ 'soco.review.read': '2' }, m)).toEqual(emptyFilters());
  });

  it('builds the legacy filter: escaped, lower-cased, case-insensitive text; grants as 1 / -1', () => {
    expect(filterOf(m, { roleName: ' Admin (VN) ', roleDesc: '', grants: { 'soco.review.read': -1 } })).toEqual({
      role_name: { $options: 'i', $regex: 'admin \\(vn\\)' },
      'soco.review.read': -1,
    });
    expect(listParams(m, emptyFilters())).toEqual({ filter: '{}', permission: ['soco.review'] });
  });

  it('compares filters ignoring spaces and grant order', () => {
    expect(
      sameFilters(
        { roleName: 'a ', roleDesc: '', grants: { x: 1, y: -1 } },
        { roleName: 'a', roleDesc: ' ', grants: { y: -1, x: 1 } },
      ),
    ).toBe(true);
    expect(sameFilters(emptyFilters(), { ...emptyFilters(), grants: { x: 1 } })).toBe(false);
  });
});

describe('draft and save payload', () => {
  const m = menu('b2c_customer_view'); // keys: b2c-sociolla.customer-view [read, export-data], b2c-sociolla.data-visibility [show-email-customer]
  const role: RoleRow = {
    id: 'r1',
    role_name: 'CS',
    role_desc: 'Customer service',
    permission: {
      'b2c-sociolla.customer-view': { read: '1', 'export-data': 0 },
      // Other menus own the rest of this key's actions.
      'b2c-sociolla.data-visibility': { 'show-email-customer': 1, 'read-qty-gross': '1', 'read-sales-net': 0 },
    },
  };
  const other: RoleRow = { id: 'r2', role_name: 'Ops', role_desc: '', permission: {} };

  it('reads 1 and "1" as granted', () => {
    expect(draftOf([role, other], m.columns)).toEqual({
      r1: {
        'b2c-sociolla.customer-view.read': true,
        'b2c-sociolla.customer-view.export-data': false,
        'b2c-sociolla.data-visibility.show-email-customer': true,
      },
      r2: {
        'b2c-sociolla.customer-view.read': false,
        'b2c-sociolla.customer-view.export-data': false,
        'b2c-sociolla.data-visibility.show-email-customer': false,
      },
    });
  });

  it('only changed roles are sent; each key keeps the actions this menu does not edit', () => {
    const draft = draftOf([role, other], m.columns);
    draft.r1 = {
      ...draft.r1,
      'b2c-sociolla.customer-view.export-data': true,
      'b2c-sociolla.data-visibility.show-email-customer': false,
    };
    const changed = changedRoles([role, other], draft, m.columns);
    expect(changed.map((r) => r.id)).toEqual(['r1']);
    expect(bulkPayload(m, changed, draft)).toEqual({
      data: [
        {
          _id: 'r1',
          role_name: 'CS',
          role_desc: 'Customer service',
          permission: {
            'b2c-sociolla.customer-view': { read: 1, 'export-data': 1 },
            'b2c-sociolla.data-visibility': { 'show-email-customer': 0, 'read-qty-gross': '1', 'read-sales-net': 0 },
          },
        },
      ],
    });
  });

  it('column state over some roles', () => {
    const draft = draftOf([role, other], m.columns);
    expect(columnState(draft, ['r1', 'r2'], 'b2c-sociolla.customer-view.read')).toBe('some');
    expect(columnState(draft, ['r1'], 'b2c-sociolla.customer-view.read')).toBe('all');
    expect(columnState(draft, ['r2'], 'b2c-sociolla.customer-view.read')).toBe('none');
    expect(columnState(draft, [], 'b2c-sociolla.customer-view.read')).toBe('none');
  });
});
