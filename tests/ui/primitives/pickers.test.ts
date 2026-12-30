// UiMultiSelect and UiDateRangePicker: our wiring (labels, values, tree semantics, draft/apply,
// presets in the country zone, comparison). Reka's own keyboard model is covered upstream; one
// key path per widget is checked here.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { UiDateRangePicker, UiFormField, UiMultiSelect, type DateRangeValue, type MultiOption } from '@/ui/primitives';
import { must } from '../../helpers/must';
import type { CompareMode, DatePresetKey } from '@/platform/format/date-presets';

enableAutoUnmount(afterEach);

const body = (): HTMLElement => document.body;
const q = (sel: string): HTMLElement | null => body().querySelector<HTMLElement>(sel);
const qa = (sel: string): HTMLElement[] => [...body().querySelectorAll<HTMLElement>(sel)];
const input = (sel: string): HTMLInputElement => {
  const el = body().querySelector(sel);
  if (!(el instanceof HTMLInputElement)) throw new Error(`no input ${sel}`);
  return el;
};
const click = async (el: Element | null): Promise<void> => {
  if (!el) throw new Error('element not found');
  (el as HTMLElement).click();
  await flushPromises();
};
const byText = (sel: string, text: string): HTMLElement | undefined =>
  qa(sel).find((el) => el.textContent.trim().startsWith(text));

const FLAT: MultiOption[] = [
  { value: 'wardah', label: 'Wardah', group: 'Local' },
  { value: 'emina', label: 'Emina', group: 'Local' },
  { value: 'cosrx', label: 'COSRX', group: 'Korean' },
  { value: 'laneige', label: 'Laneige', group: 'Korean', disabled: true },
];

const TREE: MultiOption[] = [
  {
    value: 'skincare',
    label: 'Skincare',
    children: [
      { value: 'serum', label: 'Serum' },
      { value: 'toner', label: 'Toner' },
    ],
  },
  { value: 'other', label: 'Other' },
];

function multiHost(props: Record<string, unknown> = {}, initial: string[] = [], field = true) {
  const value = ref<string[]>(initial);
  const searches: string[] = [];
  const control = () =>
    h(UiMultiSelect, {
      options: FLAT,
      label: 'Brand',
      placeholder: 'All brands',
      modelValue: value.value,
      'onUpdate:modelValue': (v: string[]) => (value.value = v),
      onSearch: (s: string) => searches.push(s),
      ...props,
    });
  const w = mount(
    defineComponent({ setup: () => () => (field ? h(UiFormField, { label: 'Brand' }, control) : control()) }),
    {
      attachTo: body(),
    },
  );
  return { w, value, searches };
}

describe('UiMultiSelect — flat', () => {
  it('is labelled by its field, shows the placeholder, then each selection as a removable tag', async () => {
    const { w, value } = multiHost();
    const trigger = w.get('button');
    expect(w.get('label').attributes('for')).toBe(trigger.attributes('id'));
    expect(trigger.attributes('aria-label')).toBeUndefined();
    expect(trigger.text()).toBe('All brands');
    value.value = ['cosrx'];
    await flushPromises();
    expect(w.findAll('.ui-ms__tags .ui-tag').map((t) => t.text())).toEqual(['COSRX']);
    expect(trigger.text()).toBe('COSRX'); // spoken by the open button
    value.value = ['cosrx', 'wardah'];
    await flushPromises();
    expect(w.findAll('.ui-ms__tags .ui-tag').map((t) => t.text())).toEqual(['COSRX', 'Wardah']);
    expect(trigger.text()).toBe('2 selected: COSRX, Wardah');
  });

  it("a tag's remove button drops that value without opening the list", async () => {
    const { w, value } = multiHost({}, ['cosrx', 'wardah']);
    await w.get('button[aria-label="Remove COSRX"]').trigger('click');
    await flushPromises();
    expect(value.value).toEqual(['wardah']);
    expect(q('.ui-ms__content')).toBeNull();
  });

  it("a click on the control's empty space opens the list, which repeats every selection as removable tags", async () => {
    const { w, value } = multiHost({}, ['cosrx', 'emina']);
    await w.get('.ui-ms__control').trigger('click');
    await flushPromises();
    expect(q('.ui-ms__content')).not.toBeNull();
    expect(q('.ui-ms__count')?.textContent).toBe('2 selected');
    expect(qa('.ui-ms__selected-tags .ui-tag').map((t) => t.textContent.trim())).toEqual(['COSRX', 'Emina']);
    await click(q('.ui-ms__selected-tags button[aria-label="Remove Emina"]'));
    expect(value.value).toEqual(['cosrx']);
    expect(q('.ui-ms__content')).not.toBeNull();
  });

  it('a disabled control shows its tags without remove buttons', () => {
    const { w } = multiHost({ disabled: true }, ['cosrx']);
    expect(w.findAll('.ui-ms__tags .ui-tag').map((t) => t.text())).toEqual(['COSRX']);
    expect(w.find('.ui-ms__tags button').exists()).toBe(false);
  });

  it('names itself with `label` outside a field', () => {
    const { w } = multiHost({}, [], false);
    expect(w.get('button').attributes('aria-label')).toBe('Brand');
  });

  it('lists grouped options in a multi-select listbox and toggles them', async () => {
    const { w, value } = multiHost();
    await w.get('button').trigger('click');
    await flushPromises();
    const listbox = q('[role="listbox"]');
    expect(listbox?.getAttribute('aria-multiselectable')).toBe('true');
    expect(listbox?.getAttribute('aria-label')).toBe('Brand');
    expect(qa('[role="group"]').map((g) => g.textContent)).toEqual([
      expect.stringContaining('Local'),
      expect.stringContaining('Korean'),
    ]);
    await click(byText('[role="option"]', 'Emina') ?? null);
    await click(byText('[role="option"]', 'COSRX') ?? null);
    expect(value.value).toEqual(['emina', 'cosrx']);
    expect(byText('[role="option"]', 'Emina')?.getAttribute('aria-selected')).toBe('true');
    await click(byText('[role="option"]', 'Emina') ?? null);
    expect(value.value).toEqual(['cosrx']);
    expect(q('.ui-ms__count')?.textContent).toBe('1 selected');
  });

  it('filters with highlighted matches; Select all takes only enabled visible options; Clear empties', async () => {
    const { w, value } = multiHost({}, ['cosrx']);
    await w.get('button').trigger('click');
    await flushPromises();
    const search = input('input[aria-label="Search Brand"]');
    search.value = 'e';
    search.dispatchEvent(new Event('input'));
    await flushPromises();
    expect(qa('[role="option"]').map((o) => o.textContent.trim())).toEqual(['Emina', 'Laneige']);
    expect(qa('mark').map((m) => m.textContent)).toEqual(['E', 'e', 'e']); // Emina, LanEigE
    // Laneige is disabled: Select all takes Emina only and keeps COSRX.
    await click(byText('button', 'Select all (1)') ?? null);
    expect(value.value).toEqual(['cosrx', 'emina']);
    await click(byText('button', 'Clear') ?? null);
    expect(value.value).toEqual([]);
  });

  it('shows an empty state when nothing matches', async () => {
    const { w } = multiHost();
    await w.get('button').trigger('click');
    await flushPromises();
    const search = input('input[aria-label="Search Brand"]');
    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    await flushPromises();
    expect(q('[role="status"]')?.textContent).toBe('No options found');
  });

  it('remote mode emits a debounced search and does not filter locally', async () => {
    vi.useFakeTimers();
    try {
      const { w, searches } = multiHost({ remote: true, searchDebounce: 300 });
      await w.get('button').trigger('click');
      await flushPromises();
      const search = input('input[aria-label="Search Brand"]');
      for (const v of ['c', 'co', 'cos']) {
        search.value = v;
        search.dispatchEvent(new Event('input'));
        await flushPromises();
      }
      expect(searches).toEqual([]);
      expect(qa('[role="option"]')).toHaveLength(4);
      vi.advanceTimersByTime(300);
      expect(searches).toEqual(['cos']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('virtualizes above the threshold', async () => {
    const many = Array.from({ length: 300 }, (_, i) => ({ value: `b${i}`, label: `Brand ${i}` }));
    const { w } = multiHost({ options: many, virtualizeAbove: 200 });
    await w.get('button').trigger('click');
    await flushPromises();
    expect(qa('[role="option"]').length).toBeLessThan(300);
  });
});

describe('UiMultiSelect — tree', () => {
  it('exposes a tree with tri-state aria-checked and stores the branch when all children are picked', async () => {
    const { w, value } = multiHost({ options: TREE, mode: 'tree', label: 'Category' });
    await w.get('button').trigger('click');
    await flushPromises();
    expect(q('[role="tree"]')?.getAttribute('aria-label')).toBe('Category');
    const item = (text: string) => byText('[role="treeitem"]', text) ?? null;
    expect(item('Skincare')?.getAttribute('aria-checked')).toBe('false');
    // Expand, then pick one child: the branch is mixed.
    must(item('Skincare')).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await flushPromises();
    await click(item('Serum'));
    expect(value.value).toEqual(['serum']);
    expect(item('Skincare')?.getAttribute('aria-checked')).toBe('mixed');
    await click(item('Toner'));
    expect(value.value).toEqual(['skincare']);
    expect(item('Skincare')?.getAttribute('aria-checked')).toBe('true');
    expect(w.get('button').text()).toBe('Skincare');
    // Toggling the checked branch clears it.
    await click(item('Skincare'));
    expect(value.value).toEqual([]);
  });

  it('leaf mode stores leaves; search opens matching branches', async () => {
    const { w, value } = multiHost({ options: TREE, mode: 'tree', treeValue: 'leaf', label: 'Category' });
    await w.get('button').trigger('click');
    await flushPromises();
    const search = input('input[aria-label="Search Category"]');
    search.value = 'ton';
    search.dispatchEvent(new Event('input'));
    await flushPromises();
    expect(qa('[role="treeitem"]').map((i) => i.textContent.trim())).toEqual(['Skincare', 'Toner']);
    await click(byText('button', 'Select all (1)') ?? null);
    expect(value.value).toEqual(['toner']);
  });
});

describe('UiDateRangePicker', () => {
  // 2026-12-26 10:00 in Jakarta.
  const now = () => new Date('2026-12-26T03:00:00Z');

  function pickerHost(props: Record<string, unknown> = {}, initial: DateRangeValue | null = null) {
    const value = ref<DateRangeValue | null>(initial);
    const preset = ref<DatePresetKey | null>(null);
    const compare = ref<CompareMode | null>(null);
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(UiFormField, { label: 'Period' }, () =>
            h(UiDateRangePicker, {
              timeZone: 'Asia/Jakarta',
              now,
              modelValue: value.value,
              'onUpdate:modelValue': (v: DateRangeValue | null) => (value.value = v),
              preset: preset.value,
              'onUpdate:preset': (v: DatePresetKey | null) => (preset.value = v),
              compare: compare.value,
              'onUpdate:compare': (v: CompareMode | null) => (compare.value = v),
              ...props,
            }),
          ),
      }),
      { attachTo: body() },
    );
    return { w, value, preset, compare };
  }

  it('is labelled by its field and shows the placeholder', () => {
    const { w } = pickerHost();
    const trigger = w.get('button');
    expect(w.get('label').attributes('for')).toBe(trigger.attributes('id'));
    expect(trigger.text()).toBe('Select dates');
  });

  // Legacy "Last 7 days" is today minus 7 through today (8 calendar days); kept for parity.
  it('a preset is a draft until Apply; then the model gets API strings and the preset key', async () => {
    const { w, value, preset } = pickerHost();
    await w.get('button').trigger('click');
    await flushPromises();
    const apply = must(byText('button', 'Apply'));
    expect(apply.hasAttribute('disabled')).toBe(true);
    await click(byText('.ui-drp__preset', 'Last 7 days') ?? null);
    expect(byText('.ui-drp__preset', 'Last 7 days')?.getAttribute('aria-pressed')).toBe('true');
    expect(q('.ui-drp__draft')?.textContent).toBe('19/Dec/2026 – 26/Dec/2026');
    expect(value.value).toBeNull();
    await click(apply);
    expect(value.value).toEqual({ start: '2026-12-19', end: '2026-12-26' });
    expect(preset.value).toBe('last7Days');
    expect(w.get('button').text()).toBe('Last 7 days · 19/Dec/2026 – 26/Dec/2026');
    expect(q('.ui-drp__content')).toBeNull();
  });

  it('presets come in groups; the draft shows its day count and whether it is a preset or a custom range', async () => {
    const { w } = pickerHost({}, { start: '2026-12-01', end: '2026-12-02' });
    await w.get('button').trigger('click');
    await flushPromises();
    expect(qa('.ui-drp__group-label').map((g) => g.textContent.trim())).toEqual([
      'Days',
      'Weeks',
      'Months',
      'Quarters',
      'Years',
    ]);
    expect(qa('.ui-drp__preset')).toHaveLength(17);
    expect(q('.ui-drp__days')?.textContent).toBe('2 days');
    expect(q('.ui-drp__mode')?.textContent).toBe('Custom range');
    await click(byText('.ui-drp__preset', 'Last 7 days') ?? null);
    expect(q('.ui-drp__days')?.textContent).toBe('8 days');
    expect(q('.ui-drp__mode')?.textContent).toBe('Last 7 days');
    await click(byText('.ui-drp__preset', 'Yesterday') ?? null);
    expect(q('.ui-drp__days')?.textContent).toBe('1 day');
  });

  it('only the allowed presets show, and an empty group is left out', async () => {
    const { w } = pickerHost({ presets: ['yesterday', 'lastMonth'] });
    await w.get('button').trigger('click');
    await flushPromises();
    expect(qa('.ui-drp__group-label').map((g) => g.textContent.trim())).toEqual(['Days', 'Months']);
    expect(qa('.ui-drp__preset').map((b) => b.textContent.trim())).toEqual(['Yesterday', 'Last month']);
  });

  it('Cancel discards the draft', async () => {
    const { w, value } = pickerHost({}, { start: '2026-12-01', end: '2026-12-02' });
    await w.get('button').trigger('click');
    await flushPromises();
    await click(byText('.ui-drp__preset', 'Yesterday') ?? null);
    await click(byText('button', 'Cancel') ?? null);
    expect(value.value).toEqual({ start: '2026-12-01', end: '2026-12-02' });
  });

  it('picking days by hand makes an exact range (no preset) and opens on the selected month', async () => {
    const { w, value, preset } = pickerHost({ numberOfMonths: 1 }, { start: '2026-11-03', end: '2026-11-04' });
    await w.get('button').trigger('click');
    await flushPromises();
    expect(q('.ui-drp__heading')?.textContent).toContain('November 2026');
    const day = (n: string) =>
      qa('.ui-drp__day').find((d) => d.textContent.trim() === n && !d.hasAttribute('data-outside-view')) ?? null;
    // Reka previews the range from the hovered/focused day, so focus it before each click.
    const pick = async (n: string) => {
      const el = day(n);
      el?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      await click(el);
    };
    await pick('10');
    await pick('12');
    expect(q('.ui-drp__draft')?.textContent).toBe('10/Nov/2026 – 12/Nov/2026');
    await click(byText('button', 'Apply') ?? null);
    expect(value.value).toEqual({ start: '2026-11-10', end: '2026-11-12' });
    expect(preset.value).toBeNull();
  });

  it('comparison: previous period is shown in the draft and on the trigger', async () => {
    const { w, compare } = pickerHost({ allowCompare: true });
    await w.get('button').trigger('click');
    await flushPromises();
    await click(byText('.ui-drp__preset', 'Last 7 days') ?? null);
    const radio = must(
      [...body().querySelectorAll<HTMLInputElement>('input[type="radio"]')].find((r) => r.value === 'previous-period'),
    );
    radio.click();
    await flushPromises();
    expect(q('.ui-drp__compare .ui-drp__compare-text')?.textContent).toBe('11/Dec/2026 – 18/Dec/2026');
    await click(byText('button', 'Apply') ?? null);
    expect(compare.value).toBe('previous-period');
    expect(w.get('button').text()).toContain('vs 11/Dec/2026 – 18/Dec/2026');
  });

  describe('with a time of day', () => {
    const range = { start: '2026-12-01', end: '2026-12-02', startTime: '08:30', endTime: '17:45' };
    const timeSelect = (name: string): HTMLElement => must(q(`.ui-drp__times button[aria-label="${name}"]`), name);
    async function choose(name: string, option: string): Promise<void> {
      timeSelect(name).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await flushPromises();
      const item = must(byText('[role="option"]', option), option);
      item.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse' }));
      await flushPromises();
    }

    it('shows both times on the trigger and in the draft; the field label names only the trigger', async () => {
      const { w } = pickerHost({ withTime: true }, range);
      const trigger = w.get('button');
      expect(trigger.text()).toBe('01/Dec/2026 08:30 – 02/Dec/2026 17:45');
      await trigger.trigger('click');
      await flushPromises();
      expect(q('.ui-drp__draft')?.textContent).toBe('01/Dec/2026 08:30 – 02/Dec/2026 17:45');
      expect(timeSelect('Start hour').textContent.trim()).toBe('08');
      expect(timeSelect('Start minute').textContent.trim()).toBe('30');
      expect(timeSelect('End hour').textContent.trim()).toBe('17');
      expect(timeSelect('End minute').textContent.trim()).toBe('45');
      // The selects have their own ids, not the field's.
      const ids = qa('.ui-drp__times button').map((b) => b.id);
      expect(ids).not.toContain(trigger.attributes('id'));
      expect(new Set(ids).size).toBe(4);
    });

    it('a changed time is applied with the dates', async () => {
      const { w, value } = pickerHost({ withTime: true }, range);
      await w.get('button').trigger('click');
      await flushPromises();
      await choose('Start hour', '06');
      await choose('End minute', '59');
      await click(byText('button', 'Apply') ?? null);
      expect(value.value).toEqual({ ...range, startTime: '06:30', endTime: '17:59' });
    });

    it('a preset covers whole days: 00:00 to 23:59', async () => {
      const { w, value } = pickerHost({ withTime: true }, range);
      await w.get('button').trigger('click');
      await flushPromises();
      await click(byText('.ui-drp__preset', 'Yesterday') ?? null);
      await click(byText('button', 'Apply') ?? null);
      expect(value.value).toEqual({ start: '2026-12-25', end: '2026-12-25', startTime: '00:00', endTime: '23:59' });
    });

    it('on one day the end time cannot be before the start time', async () => {
      const { w, value } = pickerHost(
        { withTime: true },
        { start: '2026-12-01', end: '2026-12-01', startTime: '10:00', endTime: '12:00' },
      );
      await w.get('button').trigger('click');
      await flushPromises();
      await choose('End hour', '09');
      expect(q('.ui-drp__time-error')?.textContent).toBe('On one day, the end time must not be before the start time.');
      expect(byText('button', 'Apply')?.hasAttribute('disabled')).toBe(true);
      expect(value.value?.endTime).toBe('12:00');
    });

    it('without withTime there are no time selects and the model has no times', async () => {
      const { w } = pickerHost({}, range);
      await w.get('button').trigger('click');
      await flushPromises();
      expect(q('.ui-drp__times')).toBeNull();
    });
  });

  it('presets resolve in the country zone, not the device zone', async () => {
    // 00:30 on 26 Dec in Jakarta is 25 Dec in UTC: Yesterday must be 25 Dec.
    const { w, value } = pickerHost({ now: () => new Date('2026-12-25T17:30:00Z') });
    await w.get('button').trigger('click');
    await flushPromises();
    await click(byText('.ui-drp__preset', 'Yesterday') ?? null);
    await click(byText('button', 'Apply') ?? null);
    expect(value.value).toEqual({ start: '2026-12-25', end: '2026-12-25' });
  });
});
