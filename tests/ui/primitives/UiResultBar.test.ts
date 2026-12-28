import { mount } from '@vue/test-utils';
import UiResultBar from '@/ui/primitives/UiResultBar.vue';
import UiStaleNotice from '@/ui/primitives/UiStaleNotice.vue';

describe('UiResultBar', () => {
  const at = new Date(2026, 11, 28, 17, 45).getTime();

  it('shows the details on the left and the results time as a pill on the right', () => {
    const w = mount(UiResultBar, { props: { updatedAt: at }, slots: { default: '<p class="n">3 products</p>' } });
    expect(w.find('.ui-result-bar__start .n').text()).toBe('3 products');
    const time = w.find('.ui-result-bar__time');
    expect(time.text()).toMatch(/^Results from 05[.:]45/);
    expect(time.attributes('aria-live')).toBe('polite');
    expect(time.classes()).not.toContain('ui-result-bar__time--stale');
  });

  it('draws nothing in the pill before any results, and marks stale results as outdated', async () => {
    const w = mount(UiResultBar, { props: { updatedAt: null } });
    expect(w.find('.ui-result-bar__time').text()).toBe('');
    await w.setProps({ updatedAt: at, stale: true });
    expect(w.find('.ui-result-bar__time--stale').text()).toMatch(/· outdated$/);
  });
});

describe('UiStaleNotice', () => {
  it('names what changed and the button to press, as a status message', () => {
    const w = mount(UiStaleNotice, { props: { subject: 'Years', action: 'Generate' } });
    expect(w.attributes('role')).toBe('status');
    expect(w.text()).toBe('Years changed. These results are for your previous search; press Generate to update them.');
    expect(mount(UiStaleNotice).text()).toContain('Filters changed.');
  });
});
