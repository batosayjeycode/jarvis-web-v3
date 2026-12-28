// Home page in the real app shell: tiles, directory search, profile and country access from the session.
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { start } from '../../helpers/app-harness';
import { sessionNamed } from '../../fixtures/sessions';

enableAutoUnmount(afterEach);

const open = (session = 'admin', user: Record<string, unknown> = {}) =>
  start('/', {
    storedUser: { id: 1, token: 't' },
    meSession: {
      ...sessionNamed(session),
      country_code: [
        { code: 'id', name: 'Indonesia' },
        { code: 'vn', name: 'Vietnam' },
      ],
    },
    meUser: {
      name: 'Ana Putri',
      user_name: 'ana.putri',
      role_name: 'Data Analyst',
      date_of_birth: '1990-05-17',
      address: [{ country: { name: 'Indonesia' }, city: { name: 'Jakarta' } }],
      ...user,
    },
  });

describe('home page', () => {
  it('greets by first name and counts what the session can open', async () => {
    const { wrapper, session } = await open();
    expect(wrapper.get('.jv-home__title').text()).toMatch(/^Good (morning|afternoon|evening), Ana$/);
    const leaves = wrapper.findAll('.jv-home__link').length;
    expect(leaves).toBeGreaterThan(5);
    const stats = wrapper.findAll('.jv-home__stats li').map((li) => li.text());
    expect(stats).toEqual([
      `${String(leaves)}Reports`,
      `${String(wrapper.findAll('.jv-home__section').length)}Sections`,
      '2Countries',
    ]);
    expect(wrapper.get('.jv-home__eyebrow').text()).toContain('Indonesia');
    expect(session.state.activeCountry).toBe('id');
  });

  it('the hero photo is optional: hidden until it loads, dropped if the file is missing', async () => {
    const { wrapper } = await open();
    const photo = wrapper.get('img.jv-home__photo');
    expect(photo.attributes('src')).toBe('/img/home-showcase.jpg');
    expect(photo.attributes('alt')).toBe('');
    expect(photo.classes()).not.toContain('is-shown');
    await photo.trigger('load');
    expect(wrapper.get('img.jv-home__photo').classes()).toContain('is-shown');
    expect(wrapper.get('.jv-home__tint').classes()).toContain('is-shown');
    await wrapper.get('img.jv-home__photo').trigger('error');
    expect(wrapper.find('img.jv-home__photo').exists()).toBe(false);
  });

  it('quick access: one tile per shown dashboard-flagged menu, linking to it', async () => {
    const { wrapper, session } = await open();
    const expected = session.shortcuts.filter((s) => s.dashboard);
    expect(expected.length).toBeGreaterThan(0);
    const tiles = wrapper.findAll('a.jv-home__tile');
    expect(tiles.map((t) => t.attributes('href'))).toEqual(expected.map((s) => s.route));
    expect(tiles[0]?.find('.jv-home__tile-name').text()).toBe(expected[0]?.name);
    // Legacy: Sinclair Footfall is one of them.
    expect(tiles.some((t) => t.attributes('href') === '/sinclair/footfall')).toBe(true);
  });

  it('no tiles card when the role sees no flagged menu; the directory says when nothing is open', async () => {
    const { wrapper } = await open('no-permission');
    expect(wrapper.find('.jv-home__tiles').exists()).toBe(false);
    expect(wrapper.find('.jv-home__none').text()).toBe('No reports are available for your role.');
  });

  it('the directory lists every report the sidebar shows, and the search narrows it with highlights', async () => {
    const { wrapper } = await open();
    const all = wrapper.findAll('.jv-home__link').length;
    const input = wrapper.get('input.jv-home__search');
    await input.setValue('footfall');
    await input.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    const links = wrapper.findAll('.jv-home__link');
    expect(links.map((l) => l.text())).toEqual(['Footfall']);
    expect(links[0]?.find('mark').text().toLowerCase()).toBe('footfall');
    expect(wrapper.get('.jv-home__reports .jv-home__count').text()).toBe(`1 of ${String(all)}`);

    await input.setValue('no such report');
    await input.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(wrapper.findAll('.jv-home__link')).toHaveLength(0);
    await wrapper.get('.jv-home__reports button.jv-button--primary').trigger('click'); // Clear filters
    await flushPromises();
    expect(wrapper.findAll('.jv-home__link')).toHaveLength(all);
  });

  it('profile: name, email, role, then the remaining legacy fields; Edit opens /profile', async () => {
    const { wrapper } = await open();
    expect(wrapper.get('.jv-home__name').text()).toBe('Ana Putri');
    expect(wrapper.get('.jv-home__email').text()).toBe('u@example.test');
    expect(wrapper.get('.jv-home__role').text()).toBe('Data Analyst');
    expect(wrapper.get('.jv-home__avatar--initials').text()).toBe('AP');
    const fields = wrapper.findAll('.jv-home__field').map((f) => [f.get('dt').text(), f.get('dd').text()]);
    expect(fields).toEqual([
      ['Role', 'Data Analyst'],
      ['Username', 'ana.putri'],
      ['Date of birth', '17 May 1990'],
      ['Address', 'Indonesia, Jakarta'],
    ]);
    expect(wrapper.get('a.jv-home__edit').attributes('href')).toBe('/profile');
  });

  it('profile: a username equal to the shown name is not repeated', async () => {
    const { wrapper } = await open('admin', { name: '', user_name: 'andy' });
    await flushPromises();
    expect(wrapper.get('.jv-home__name').text()).toBe('andy');
    expect(wrapper.findAll('.jv-home__field dt').map((d) => d.text())).toEqual(['Role', 'Date of birth', 'Address']);
  });

  it('country access lists the permitted countries and marks the one being viewed', async () => {
    const { wrapper } = await open();
    const rows = wrapper.findAll('.jv-home__country');
    expect(rows.map((r) => r.text())).toEqual(['IDIndonesiaViewing', 'VNVietnam']);
    expect(rows[0]?.classes()).toContain('is-active');
  });
});
