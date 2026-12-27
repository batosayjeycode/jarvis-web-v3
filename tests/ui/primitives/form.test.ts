import { mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { UiCheckbox, UiFormField, UiInput, UiSearchInput, UiTextarea } from '@/ui/primitives';

const inField = (control: object, fieldProps: Record<string, unknown> = {}) =>
  mount(
    defineComponent({
      setup: () => () => h(UiFormField, { label: 'Email', ...fieldProps }, () => h(control)),
    }),
  );

describe('UiFormField + controls', () => {
  it('associates the label, hint and error with the control', () => {
    const w = inField(UiInput, { hint: 'Work address', error: 'Required', required: true });
    const input = w.get('input');
    const id = input.attributes('id');
    expect(id).toBeTruthy();
    expect(w.get('label').attributes('for')).toBe(id);
    expect(w.get('label').text()).toBe('Email *');
    const described = input.attributes('aria-describedby')?.split(' ') ?? [];
    expect(described.map((d) => w.get(`#${d}`).text())).toEqual(['Work address', 'Required']);
    expect(input.attributes()).toMatchObject({ 'aria-invalid': 'true', required: '' });
  });

  it('no error, no aria-invalid; textarea gets the same wiring', () => {
    const w = inField(UiTextarea);
    const ta = w.get('textarea');
    expect(w.get('label').attributes('for')).toBe(ta.attributes('id'));
    expect(ta.attributes('aria-invalid')).toBeUndefined();
    expect(ta.attributes('aria-describedby')).toBeUndefined();
  });

  it('standalone controls still get an id and their own invalid state', () => {
    const w = mount(UiInput, { props: { invalid: true }, attrs: { name: 'q', placeholder: 'x' } });
    expect(w.get('input').attributes()).toMatchObject({ name: 'q', placeholder: 'x', 'aria-invalid': 'true' });
    expect(w.get('input').attributes('id')).toMatch(/^input-/);
  });

  it('a number input still emits strings (the model type), not numbers', async () => {
    const w = mount(UiInput, { props: { modelValue: '', type: 'number' } });
    await w.find('input').setValue('7');
    expect(w.emitted('update:modelValue')).toEqual([['7']]);
  });

  it('v-model and the revealable password toggle', async () => {
    const w = mount(UiInput, { props: { modelValue: 'a', type: 'password', revealable: true } });
    await w.get('input').setValue('secret');
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual(['secret']);
    const toggle = w.get('button');
    expect(toggle.attributes()).toMatchObject({
      'aria-pressed': 'false',
      'aria-controls': w.get('input').attributes('id'),
    });
    await toggle.trigger('click');
    expect(w.get('input').attributes('type')).toBe('text');
    expect(toggle.attributes('aria-pressed')).toBe('true');
    expect(toggle.text()).toBe('Hide password');
  });
});

describe('UiSearchInput', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const searchHost = () => {
    const value = ref('');
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(UiSearchInput, { modelValue: value.value, 'onUpdate:modelValue': (v: string) => (value.value = v) }),
      }),
    );
    return { w, value };
  };

  it('updates the model after 300 ms of quiet', async () => {
    const { w, value } = searchHost();
    await w.get('input').setValue('lip');
    vi.advanceTimersByTime(299);
    expect(value.value).toBe('');
    vi.advanceTimersByTime(1);
    expect(value.value).toBe('lip');
  });

  it('Enter commits at once; the clear button and Escape empty it', async () => {
    const { w, value } = searchHost();
    await w.get('input').setValue('serum');
    await w.get('input').trigger('keydown', { key: 'Enter' });
    expect(value.value).toBe('serum');
    await w.get('button[aria-label="Clear search"]').trigger('click');
    expect(value.value).toBe('');
    await w.get('input').setValue('x');
    await w.get('input').trigger('keydown', { key: 'Escape' });
    expect(value.value).toBe('');
    expect(w.find('button[aria-label="Clear search"]').exists()).toBe(false);
  });

  it('names itself when standalone, defers to the field label inside one', () => {
    expect(
      mount(UiSearchInput, { props: { label: 'Search brands' } })
        .get('input')
        .attributes('aria-label'),
    ).toBe('Search brands');
    expect(inField(UiSearchInput).get('input').attributes('aria-label')).toBeUndefined();
  });
});

describe('UiCheckbox', () => {
  it('is a labelled native checkbox bound with v-model', async () => {
    const checked = ref(false);
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(UiCheckbox, {
            label: 'Active',
            modelValue: checked.value,
            'onUpdate:modelValue': (v: boolean) => (checked.value = v),
          }),
      }),
    );
    const input = w.get('input[type="checkbox"]');
    expect(w.get('label').text()).toBe('Active');
    await input.setValue(true);
    expect(checked.value).toBe(true);
    await input.setValue(false);
    expect(checked.value).toBe(false);
  });

  it('can be disabled', () => {
    const w = mount(UiCheckbox, { props: { label: 'Active', disabled: true } });
    expect(w.get('input').attributes('disabled')).toBeDefined();
  });
});
