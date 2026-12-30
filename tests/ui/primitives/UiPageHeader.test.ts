// The page header shows the icon of the sidebar menu holding the page when the shell provides one, and none
// otherwise.
import { mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { providePageIcon, UiPageHeader } from '@/ui/primitives';
import type { IconName } from '@/ui/primitives/icons';

describe('UiPageHeader', () => {
  it('shows the title, description and actions, with no icon outside the shell', () => {
    const w = mount(UiPageHeader, {
      props: { title: 'Permission', description: 'Who can sign in.' },
      slots: { actions: '<button>Add New</button>' },
    });
    expect(w.get('h1').text()).toBe('Permission');
    expect(w.text()).toContain('Who can sign in.');
    expect(w.get('.ui-page-header__actions').text()).toBe('Add New');
    expect(w.find('.ui-page-header__icon').exists()).toBe(false);
  });

  it("shows the shell's menu icon, hidden from screen readers, and follows it", async () => {
    const icon = ref<IconName | null>('user');
    const Shell = defineComponent({
      setup() {
        providePageIcon(() => icon.value);
        return () => h(UiPageHeader, { title: 'Permission' });
      },
    });
    const w = mount(Shell);
    expect(w.get('.ui-page-header__icon').attributes('aria-hidden')).toBe('true');
    expect(w.find('.ui-page-header__icon svg').exists()).toBe(true);
    icon.value = null;
    await w.vm.$nextTick();
    expect(w.find('.ui-page-header__icon').exists()).toBe(false);
  });
});
