// Primitives built on Reka UI: our wiring (labels, values, events, URL binding, announcements).
// Reka's own keyboard model is covered by its test suite; we check one key path per widget.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { UiDropdownMenu, UiFilterBar, UiFormField, UiSelect, UiTabs, UiTooltip } from '@/ui/primitives';

enableAutoUnmount(afterEach);

const OPTIONS = [
  { value: 'id', label: 'Indonesia', group: 'Asia' },
  { value: 'vn', label: 'Vietnam', group: 'Asia' },
  { value: 'sg', label: 'Singapore', group: 'Asia', disabled: true },
  { value: 'xx', label: 'Other' },
];

describe('UiSelect', () => {
  function selectHost(
    initial: string | null = null,
    fieldProps: { label: string; error?: string } | null = { label: 'Country' },
  ) {
    const value = ref<string | null>(initial);
    const select = () =>
      h(UiSelect, {
        options: OPTIONS,
        modelValue: value.value,
        'onUpdate:modelValue': (v: string | null) => (value.value = v),
        label: 'Country',
      });
    const w = mount(
      defineComponent({ setup: () => () => (fieldProps ? h(UiFormField, fieldProps, select) : select()) }),
      { attachTo: document.body },
    );
    return { w, value };
  }

  it('the field label names the trigger; placeholder shows until a value is chosen', () => {
    const { w } = selectHost(null, { label: 'Country', error: 'Pick one' });
    const trigger = w.get('button');
    expect(w.get('label').attributes('for')).toBe(trigger.attributes('id'));
    expect(trigger.attributes('aria-label')).toBeUndefined();
    expect(trigger.attributes('aria-invalid')).toBe('true');
    expect(trigger.text()).toContain('Select…');
  });

  it('standalone it is named by `label`; it shows the selected label', () => {
    const { w } = selectHost('vn', null);
    expect(w.get('button').attributes('aria-label')).toBe('Country');
    expect(w.get('button').text()).toContain('Vietnam');
  });

  it('opens with the keyboard, lists groups, skips disabled, and selects', async () => {
    const { w, value } = selectHost('id');
    await w.get('button').trigger('keydown', { key: 'Enter' });
    await flushPromises();
    const listbox = document.body.querySelector('[role="listbox"]');
    expect(listbox).not.toBeNull();
    const options = [...document.body.querySelectorAll('[role="option"]')];
    expect(options.map((o) => o.textContent.trim())).toEqual(['Indonesia', 'Vietnam', 'Singapore', 'Other']);
    expect(options[2]?.getAttribute('aria-disabled')).toBe('true');
    expect(options[0]?.getAttribute('aria-selected')).toBe('true');
    expect(document.body.textContent).toContain('Asia');
    (options[1] as HTMLElement).dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse' }));
    await flushPromises();
    expect(value.value).toBe('vn');
  });
});

describe('UiTabs', () => {
  function tabsHost() {
    const active = ref('summary');
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(
            UiTabs,
            {
              tabs: [
                { value: 'summary', label: 'Summary' },
                { value: 'detail', label: 'Detail' },
                { value: 'export', label: 'Export', disabled: true },
              ],
              label: 'Report sections',
              modelValue: active.value,
              'onUpdate:modelValue': (v: string) => (active.value = v),
            },
            { summary: () => h('p', { class: 'p-summary' }, 'S'), detail: () => h('p', { class: 'p-detail' }, 'D') },
          ),
      }),
      { attachTo: document.body },
    );
    return { w, active };
  }

  it('is a labelled tablist; only the active panel is mounted', () => {
    const { w } = tabsHost();
    expect(w.get('[role="tablist"]').attributes('aria-label')).toBe('Report sections');
    const tabs = w.findAll('[role="tab"]');
    expect(tabs.map((t) => t.attributes('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(w.find('.p-summary').exists()).toBe(true);
    expect(w.find('.p-detail').exists()).toBe(false);
    const panel = w.get('[role="tabpanel"]');
    expect(panel.attributes('aria-labelledby')).toBe(tabs[0]?.attributes('id'));
  });

  it('ArrowRight moves to and activates the next tab; disabled tabs are skipped', async () => {
    const { w, active } = tabsHost();
    const tabs = w.findAll('[role="tab"]');
    await flushPromises(); // Reka registers its roving-focus collection after mount
    (tabs[0]?.element as HTMLElement).focus();
    await tabs[0]?.trigger('keydown', { key: 'ArrowRight' });
    // Reka moves roving focus asynchronously.
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(tabs[1]?.element);
    });
    await tabs[1]?.trigger('focus');
    await flushPromises();
    expect(active.value).toBe('detail');
    expect(w.find('.p-detail').exists()).toBe(true);
    expect(w.find('.p-summary').exists()).toBe(false);
  });
});

describe('UiDropdownMenu', () => {
  it('the default trigger is a named menu button; choosing an item emits its key', async () => {
    const chosen: string[] = [];
    const w = mount(UiDropdownMenu, {
      props: {
        items: [
          { key: 'edit', label: 'Edit', icon: 'edit' },
          { key: 'delete', label: 'Delete', danger: true, separated: true },
        ],
        onSelect: (k: string) => chosen.push(k),
      },
      attachTo: document.body,
    });
    const trigger = w.get('button');
    expect(trigger.attributes()).toMatchObject({
      'aria-label': 'More actions',
      'aria-haspopup': 'menu',
      'aria-expanded': 'false',
    });
    await trigger.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    const items = [...document.body.querySelectorAll('[role="menuitem"]')];
    expect(items.map((i) => i.textContent.trim())).toEqual(['Edit', 'Delete']);
    expect(document.body.querySelector('[role="separator"]')).not.toBeNull();
    (items[1] as HTMLElement).click();
    await flushPromises();
    expect(chosen).toEqual(['delete']);
  });
});

describe('UiTooltip', () => {
  it('shows its text when the trigger gets keyboard focus', async () => {
    const w = mount(UiTooltip, {
      props: { content: 'Gross merchandise value', delay: 0 },
      slots: { default: '<button>GMV</button>' },
      attachTo: document.body,
    });
    await w.get('button').trigger('focus');
    await flushPromises();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe('Gross merchandise value');
  });
});

describe('UiFilterBar', () => {
  function barHost() {
    const filters = ref([
      { key: 'brand', label: 'Brand', value: 'Wardah' },
      { key: 'country', label: 'Country', value: 'Vietnam' },
    ]);
    const count = ref<number | null>(120);
    const events: string[] = [];
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(UiFilterBar, {
            filters: filters.value,
            resultCount: count.value,
            onRemove: (k: string) => {
              events.push(`remove:${k}`);
              filters.value = filters.value.filter((f) => f.key !== k);
              count.value = 300;
            },
            'onClear-all': () => events.push('clear'),
          }),
      }),
    );
    return { w, events };
  }

  it('chips have specific remove names; removing announces the new count', async () => {
    const { w, events } = barHost();
    const live = w.get('[aria-live="polite"]');
    expect(live.text()).toBe('');
    await w.get('button[aria-label="Remove filter Brand: Wardah"]').trigger('click');
    expect(events).toEqual(['remove:brand']);
    expect(live.text()).toBe('Filters updated, 300 results');
    expect(w.findAll('[aria-label="Applied filters"] li')).toHaveLength(1);
  });

  it('Clear all emits; no chips, no Clear all', async () => {
    const { w, events } = barHost();
    const clear = w.findAll('button').find((b) => b.text() === 'Clear all');
    await clear?.trigger('click');
    expect(events).toEqual(['clear']);
    expect(
      mount(UiFilterBar, { props: { filters: [] } })
        .find('button')
        .exists(),
    ).toBe(false);
  });
});
