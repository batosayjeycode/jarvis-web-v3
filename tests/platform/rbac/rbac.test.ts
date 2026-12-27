import access from '../../fixtures/legacy/rbac.has-access.json';
import guards from '../../fixtures/legacy/rbac.route-guards.json';
import tabs from '../../fixtures/legacy/rbac.tab-redirect.json';
import routeTable from '@/app/router/route-table.generated.json';
import { decode } from '../../fixtures/decode';
import { sessionNamed } from '../../fixtures/sessions';
import {
  canEnterRoute,
  hasAccess,
  hasAccessAll,
  hasAccessAny,
  permissionValue,
  tabRedirect,
  type PermissionPair,
} from '@/platform/rbac';

const valueSession = {
  role_permission: {
    k: {
      s1: '1',
      s0: '0',
      n1: 1,
      n0: 0,
      t: true,
      f: false,
      strTrue: 'true',
      str2: '2',
      empty: '',
      nul: null,
      csv: 'SBI,SRI',
    },
  },
};

describe('hasAccess matches legacy (rbac.has-access.json)', () => {
  const rows = decode(access.hasAccess) as {
    roleKey?: string;
    permKey?: string;
    hasAccess: boolean;
    permissionValue: unknown;
  }[];
  it.each(rows)('[$roleKey, $permKey]', (row) => {
    expect(hasAccess(valueSession, row.roleKey, row.permKey)).toBe(row.hasAccess);
    if (row.roleKey && row.permKey)
      expect(permissionValue(valueSession, row.roleKey, row.permKey)).toStrictEqual(row.permissionValue);
  });

  it('no session → false', () => {
    expect(hasAccess(null, 'k', 's1')).toBe(access.hasAccessWithoutSession);
  });

  it.each(access.hasAccessOns)('hasAccessOns($args)', ({ args, result }) => {
    const every = typeof args.at(-1) === 'boolean' ? (args.at(-1) as boolean) : false;
    const pairs = args.filter((a): a is string[] => Array.isArray(a)) as unknown as PermissionPair[];
    const actual = every ? hasAccessAll(valueSession, pairs) : hasAccessAny(valueSession, pairs);
    if (pairs.length === 0 && every) {
      // Intentional difference (D-01): legacy `hasAccessOns(true)` → true; v3 → false.
      expect(result).toBe(true);
      expect(actual).toBe(false);
    } else {
      expect(actual).toBe(result);
    }
  });
});

describe('route guard matches legacy once the session is known (rbac.route-guards.json)', () => {
  const byKey = new Map(routeTable.routes.map((r) => [`${r.path}|${r.name ?? ''}`, r]));
  // Retired pages (product decision) have no v3 route at all, whatever the session.
  const retired = new Set(routeTable.retired.map((r) => `${r.path}|${r.name}`));
  for (const [sessionName, rows] of Object.entries(guards.guards)) {
    it.each(rows)(`${sessionName}: $path`, (row) => {
      const key = `${row.path}|${row.name ?? ''}`;
      if (retired.has(key)) {
        expect(byKey.has(key), 'a retired route must not be in the route table').toBe(false);
        return;
      }
      const route = byKey.get(key);
      expect(route, 'route missing from route-table.generated.json').toBeDefined();
      const allowed = canEnterRoute(route?.permission as PermissionPair[] | null, sessionNamed(sessionName));
      expect(allowed ? 'next()' : { path: '/404' }).toEqual(row.menusLoaded);
    });
  }
});

describe('tab redirect matches legacy (rbac.tab-redirect.json)', () => {
  it.each(tabs.cases)('query $query with tabs $tabs', (c) => {
    const result = tabRedirect({ path: '/p', query: c.query }, c.tabs);
    const expected = c.events.map((e) => e.to);
    expect(result ? [result] : []).toEqual(expected);
  });
});
