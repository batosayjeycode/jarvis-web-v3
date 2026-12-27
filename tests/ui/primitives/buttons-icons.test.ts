import { mount } from '@vue/test-utils';
import { ICONS, isIconName, UiButton, UiButtonGroup, UiIcon, UiIconButton, UiSpinner } from '@/ui/primitives';

describe('UiButton', () => {
  it('is a native type=button by default with the legacy variant classes', () => {
    const w = mount(UiButton, { props: { variant: 'danger', size: 'sm' }, slots: { default: 'Delete' } });
    const b = w.get('button');
    expect(b.attributes('type')).toBe('button');
    expect(b.classes()).toEqual(expect.arrayContaining(['jv-button', 'jv-button--danger', 'jv-button--sm']));
    expect(b.text()).toBe('Delete');
  });

  it('emits click; loading stays focusable, sets aria-busy and swallows clicks', async () => {
    const w = mount(UiButton, { props: { loading: true }, slots: { default: 'Save' } });
    expect(w.get('button').attributes('aria-busy')).toBe('true');
    expect(w.get('button').attributes('disabled')).toBeUndefined();
    await w.get('button').trigger('click');
    expect(w.emitted('click')).toBeUndefined();
    await w.setProps({ loading: false });
    expect(w.get('button').attributes('aria-busy')).toBeUndefined();
    await w.get('button').trigger('click');
    expect(w.emitted('click')).toHaveLength(1);
  });

  it('disabled is the native attribute; icon renders before the label', () => {
    const w = mount(UiButton, { props: { disabled: true, icon: 'check', type: 'submit' }, slots: { default: 'OK' } });
    expect(w.get('button').attributes()).toMatchObject({ disabled: '', type: 'submit' });
    expect(w.find('svg[aria-hidden="true"]').exists()).toBe(true);
  });
});

describe('UiIconButton', () => {
  it('uses the required label as accessible name and tooltip', () => {
    const w = mount(UiIconButton, { props: { icon: 'close', label: 'Close panel' } });
    expect(w.get('button').attributes()).toMatchObject({ 'aria-label': 'Close panel', title: 'Close panel' });
  });

  it('is a toggle only when pressed is given', async () => {
    const w = mount(UiIconButton, { props: { icon: 'pin', label: 'Pin' } });
    expect(w.get('button').attributes('aria-pressed')).toBeUndefined();
    await w.setProps({ pressed: false });
    expect(w.get('button').attributes('aria-pressed')).toBe('false');
  });
});

describe('UiButtonGroup', () => {
  it('groups with a label', () => {
    const w = mount(UiButtonGroup, { props: { label: 'View' }, slots: { default: '<button>A</button>' } });
    expect(w.get('[role="group"]').attributes('aria-label')).toBe('View');
  });
});

describe('UiIcon / UiSpinner', () => {
  it('icons are decorative unless labelled', async () => {
    const w = mount(UiIcon, { props: { name: 'search' } });
    expect(w.attributes()).toMatchObject({ 'aria-hidden': 'true', focusable: 'false' });
    expect(w.attributes('role')).toBeUndefined();
    await w.setProps({ label: 'Search' });
    expect(w.attributes()).toMatchObject({ role: 'img', 'aria-label': 'Search' });
    expect(w.attributes('aria-hidden')).toBeUndefined();
  });

  it('every icon has valid path data', () => {
    for (const [name, paths] of Object.entries(ICONS)) {
      expect(isIconName(name)).toBe(true);
      for (const d of paths) expect(d, name).toMatch(/^M[\d\s.,MLHVCSQTAZmlhvcsqtaz-]+$/);
    }
    expect(isIconName('nope')).toBe(false);
  });

  it('a labelled spinner announces itself', () => {
    expect(
      mount(UiSpinner, { props: { label: 'Loading orders' } })
        .get('[role="status"]')
        .text(),
    ).toBe('Loading orders');
    expect(mount(UiSpinner).attributes('aria-hidden')).toBe('true');
  });
});
