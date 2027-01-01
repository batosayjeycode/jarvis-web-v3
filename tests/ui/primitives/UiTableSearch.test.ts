import { mount } from '@vue/test-utils';
import UiTableSearch from '@/ui/primitives/UiTableSearch.vue';

describe('UiTableSearch', () => {
  it('names the box and says how many rows match', async () => {
    const w = mount(UiTableSearch, { props: { modelValue: '', matching: 40, total: 40, label: 'Search users' } });
    expect(w.find('input').attributes('aria-label')).toBe('Search users');
    expect(w.find('[role="status"]').text()).toBe('');
    await w.setProps({ modelValue: 'ana', matching: 3 });
    expect(w.find('[role="status"]').text()).toBe('3 of 40 rows match');
    await w.setProps({ modelValue: 'zzz', matching: 0 });
    expect(w.find('[role="status"]').text()).toBe('No rows match “zzz”.');
  });

  it('is disabled with its reason while not every row is loaded', () => {
    const w = mount(UiTableSearch, {
      props: { matching: 0, total: 0, disabled: true, hint: 'Search works once every row is loaded.' },
    });
    expect(w.find('input').attributes('disabled')).toBeDefined();
    expect(w.find('[role="status"]').text()).toBe('Search works once every row is loaded.');
  });
});
