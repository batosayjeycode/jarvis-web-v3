// Sidebar icons and the pin (pinned: always open; unpinned: icon rail that opens on hover or keyboard focus).
import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { FALLBACK_MENU_ICON, MENU_DEFINITION, menuIcon } from '@/features/navigation';
import { isIconName } from '@/ui/primitives/icons';
import { start } from '../helpers/app-harness';
import { sessionNamed } from '../fixtures/sessions';

enableAutoUnmount(afterEach);

const KEY = 'JARVIS_V3_SIDEBAR_PINNED';

const open = (stored?: 'true' | 'false') =>
  start('/', {
    storedUser: { id: 1, token: 't' },
    meSession: { ...sessionNamed('admin'), country_code: [{ code: 'id' }] },
    storage: stored === undefined ? {} : { [KEY]: stored },
  });

const aside = (w: VueWrapper) => w.get('aside.jv-shell__sidebar');
const nav = (w: VueWrapper) => w.get('nav.jv-sidebar');
const pin = (w: VueWrapper) => w.get('button.jv-shell__pin');
const collapsed = (w: VueWrapper): boolean => nav(w).classes().includes('is-collapsed');

afterEach(() => {
  vi.useRealTimers();
});

describe('menu icons', () => {
  it('every legacy top-level icon has its own drawn stand-in; an unknown name gets the neutral one', () => {
    const legacy = MENU_DEFINITION.map((m) => m.icon).filter((i): i is string => !!i);
    expect(legacy.length).toBeGreaterThan(0);
    for (const name of legacy) expect(isIconName(menuIcon(name)), name).toBe(true);
    // Distinct per menu: no legacy name silently falls back to the neutral icon (which only fa-list-alt uses).
    expect(new Set(legacy.map(menuIcon)).size).toBe(legacy.length);
    expect(menuIcon('fa-unknown')).toBe(FALLBACK_MENU_ICON);
    expect(menuIcon(undefined)).toBe(FALLBACK_MENU_ICON);
  });

  it('each top-level menu shows an icon beside its label', async () => {
    const { wrapper } = await open();
    const tops = wrapper.findAll('.jv-sidebar__link--top');
    expect(tops.length).toBeGreaterThan(1);
    for (const t of tops) expect(t.find('.jv-sidebar__icon svg').exists()).toBe(true);
    expect(tops[0]?.text()).toBe('Home');
  });
});

describe('pin', () => {
  it('pinned by default: expanded, the page beside it; the pin button says so', async () => {
    const { wrapper } = await open();
    expect(aside(wrapper).classes()).toEqual(expect.arrayContaining(['is-pinned', 'is-expanded']));
    expect(collapsed(wrapper)).toBe(false);
    expect(pin(wrapper).attributes('aria-pressed')).toBe('true');
    expect(pin(wrapper).attributes('aria-label')).toBe('Pin sidebar');
    // In the logo row at the top, not in the menu list (CSS hides it while the sidebar is collapsed).
    expect(pin(wrapper).element.closest('.jv-shell__side-brand')).not.toBeNull();
    expect(nav(wrapper).find('button[aria-label="Pin sidebar"]').exists()).toBe(false);
  });

  it('unpinning collapses to the icon rail, saves the choice, and hides open groups', async () => {
    const { wrapper } = await open();
    const group = wrapper.findAll('button.jv-sidebar__link--top').find((b) => b.text().includes('Sinclair'));
    await group?.trigger('click');
    // The opened group's own list; v-show hides it with an inline display: none.
    const shown = (): boolean => {
      const list = group?.element.nextElementSibling as HTMLElement | null;
      return !!list && list.style.display !== 'none';
    };
    expect(shown()).toBe(true);

    await pin(wrapper).trigger('click');
    expect(aside(wrapper).classes()).not.toContain('is-pinned');
    expect(collapsed(wrapper)).toBe(true);
    expect(pin(wrapper).attributes('aria-pressed')).toBe('false');
    expect(localStorage.getItem(KEY)).toBe('false');
    expect(shown()).toBe(false);
    // Labels stay in the DOM, so links keep their accessible names in the rail.
    expect(wrapper.get('.jv-sidebar__link--top').text()).toBe('Home');

    await pin(wrapper).trigger('click');
    expect(collapsed(wrapper)).toBe(false);
    expect(localStorage.getItem(KEY)).toBe('true');
    expect(shown()).toBe(true); // the group is still open
  });

  it('a saved unpinned choice is used on the next visit', async () => {
    const { wrapper } = await open('false');
    expect(aside(wrapper).classes()).not.toContain('is-pinned');
    expect(collapsed(wrapper)).toBe(true);
  });
});

describe('below laptop width (drawer)', () => {
  it('always shows full labels and no pin button, even when saved unpinned', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      const { wrapper } = await open('false');
      expect(collapsed(wrapper)).toBe(false);
      expect(wrapper.find('button.jv-shell__pin').exists()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('unpinned: opens on hover or keyboard focus', () => {
  it('hover opens after a short delay, leaving closes after one; a quick return keeps it open', async () => {
    const { wrapper } = await open('false');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await aside(wrapper).trigger('mouseenter');
    vi.advanceTimersByTime(100);
    await flushPromises();
    expect(collapsed(wrapper)).toBe(true); // a pointer passing by does not open it
    vi.advanceTimersByTime(30);
    await flushPromises();
    expect(collapsed(wrapper)).toBe(false);
    expect(aside(wrapper).classes()).toContain('is-expanded');

    await aside(wrapper).trigger('mouseleave');
    vi.advanceTimersByTime(200);
    await flushPromises();
    expect(collapsed(wrapper)).toBe(false);
    await aside(wrapper).trigger('mouseenter'); // back in time: stays open
    vi.advanceTimersByTime(500);
    await flushPromises();
    expect(collapsed(wrapper)).toBe(false);

    await aside(wrapper).trigger('mouseleave');
    vi.advanceTimersByTime(260);
    await flushPromises();
    expect(collapsed(wrapper)).toBe(true);
  });

  it('keyboard focus inside opens it at once; focus leaving closes it', async () => {
    const { wrapper } = await open('false');
    const link = wrapper.get('.jv-sidebar__link--top');
    await link.trigger('focusin');
    expect(collapsed(wrapper)).toBe(false);
    // Moving within the sidebar keeps it open.
    await aside(wrapper).trigger('focusout', { relatedTarget: wrapper.findAll('.jv-sidebar__link--top')[1]?.element });
    expect(collapsed(wrapper)).toBe(false);
    await aside(wrapper).trigger('focusout', { relatedTarget: document.body });
    expect(collapsed(wrapper)).toBe(true);
  });

  it('focus from a click (the pin button, a link) does not hold it open once the pointer leaves', async () => {
    const { wrapper } = await open();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await aside(wrapper).trigger('mouseenter');
    await pin(wrapper).trigger('pointerdown');
    await pin(wrapper).trigger('focusin');
    await pin(wrapper).trigger('click'); // unpin with the mouse
    await aside(wrapper).trigger('mouseleave');
    vi.advanceTimersByTime(260);
    await flushPromises();
    expect(collapsed(wrapper)).toBe(true);
  });

  it('pinned: leaving never collapses it', async () => {
    const { wrapper } = await open();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await aside(wrapper).trigger('mouseenter');
    await aside(wrapper).trigger('mouseleave');
    vi.advanceTimersByTime(1000);
    await aside(wrapper).trigger('focusout', { relatedTarget: document.body });
    await flushPromises();
    expect(collapsed(wrapper)).toBe(false);
  });
});

describe('logo', () => {
  it('sits at the top of the sidebar: wordmark and rail mark, one home link', async () => {
    const { wrapper } = await open();
    const brand = aside(wrapper).get('a.jv-shell__home');
    expect(brand.attributes('href')).toBe('/');
    expect(brand.attributes('aria-label')).toBe('Sociolla Jarvis home');
    const imgs = brand.findAll('img');
    expect(imgs.map((i) => i.attributes('src'))).toEqual([
      '/img/sociolla-logo-white.png',
      '/img/sociolla-mark-white.png',
    ]);
    // Decorative: the link carries the name. The header copy (phones) is hidden on desktop by CSS.
    expect(imgs.map((i) => i.attributes('alt'))).toEqual(['', '']);
    expect(wrapper.get('.jv-shell').classes()).toContain('has-sidebar');
    expect(wrapper.find('button.jv-shell__drawer-toggle').exists()).toBe(true);
  });

  it('forced password change: no sidebar, so the header keeps the logo and has no menu button', async () => {
    const { wrapper } = await start('/', {
      storedUser: { id: 1, token: 't' },
      meSession: { ...sessionNamed('admin'), country_code: [{ code: 'id' }] },
      forceChange: true,
    });
    expect(wrapper.find('aside.jv-shell__sidebar').exists()).toBe(false);
    expect(wrapper.get('.jv-shell').classes()).not.toContain('has-sidebar');
    expect(wrapper.get('.jv-shell__logo img').attributes('alt')).toBe('Sociolla Jarvis home');
    expect(wrapper.find('button.jv-shell__drawer-toggle').exists()).toBe(false);
  });
});
