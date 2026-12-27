import fixture from '../../fixtures/legacy/rbac.menus.json';
import { SESSION_NAMES, sessionNamed } from '../../fixtures/sessions';
import { MENU_DEFINITION, buildShortcuts, buildSidebar, type MenuNode } from '@/features/navigation';

/** The fixture's serialization (harness util.mjs → serializeMenuTree). */
function serialize(items: readonly MenuNode[]): unknown[] {
  return items.map((item) => {
    const out: Record<string, unknown> = { name: item.name };
    if (item.route) out['route'] = item.route;
    if ('show' in item) out['show'] = item.show;
    if (item.tabMenu)
      out['tabs'] = item.tabMenu.map((t) => ({ name: t.name, section: t.section ?? null, isActive: t.isActive }));
    if (item.exportListMenu) out['exports'] = item.exportListMenu.map((e) => ({ name: e.name, isActive: e.isActive }));
    if (item.childrens) out['children'] = serialize(item.childrens);
    return out;
  });
}

const menus = fixture.menus as Record<string, Record<string, { sidebar: unknown; shortcuts: unknown }>>;

describe('menus match legacy setMenus for every session × country (rbac.menus.json)', () => {
  for (const sessionName of SESSION_NAMES) {
    for (const country of ['id', 'vn', 'sg']) {
      it(`${sessionName} / ${country}`, () => {
        const expected = menus[sessionName]?.[country];
        const sidebar = buildSidebar(MENU_DEFINITION, sessionNamed(sessionName), country);
        expect(serialize(sidebar)).toEqual(expected?.sidebar);
        expect(buildShortcuts(sidebar).map(({ name, route, parent }) => ({ name, route, parent }))).toEqual(
          expected?.shortcuts,
        );
      });
    }
  }

  it('does not reproduce the legacy mutation leak: id after vn equals a fresh id', () => {
    expect(fixture.mutationLeak.identicalToFreshId).toBe(false); // legacy bug, recorded
    const admin = sessionNamed('admin');
    buildSidebar(MENU_DEFINITION, admin, 'vn');
    expect(serialize(buildSidebar(MENU_DEFINITION, admin, 'id'))).toEqual(menus['admin']?.['id']?.sidebar);
  });

  it('never mutates the definition', () => {
    const before = JSON.stringify(MENU_DEFINITION);
    for (const s of SESSION_NAMES)
      for (const c of ['id', 'vn', 'sg']) buildSidebar(MENU_DEFINITION, sessionNamed(s), c);
    expect(JSON.stringify(MENU_DEFINITION)).toBe(before);
  });
});
