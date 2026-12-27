import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, nextTick, ref } from 'vue';
import { UiConfirmDialog, UiDrawer, UiModal } from '@/ui/primitives';

const key = (el: Element, k: string, shiftKey = false) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true }));
const dialog = () => document.body.querySelector<HTMLElement>('[aria-modal="true"]');

/** A page with a trigger button and a modal holding two inputs. */
function modalHost(props: Record<string, unknown> = {}) {
  const open = ref(false);
  const closes = ref(0);
  const w = mount(
    defineComponent({
      setup: () => () => [
        h('button', { id: 'trigger', onClick: () => (open.value = true) }, 'Open'),
        h(
          UiModal,
          {
            open: open.value,
            'onUpdate:open': (v: boolean) => (open.value = v),
            onClose: () => closes.value++,
            title: 'Edit target',
            ...props,
          },
          { default: () => [h('input', { id: 'first' }), h('input', { id: 'last' })] },
        ),
      ],
    }),
    { attachTo: document.body },
  );
  return { w, open, closes };
}

async function openFromTrigger() {
  const trigger = document.getElementById('trigger');
  trigger?.focus();
  trigger?.click();
  await flushPromises();
  return trigger;
}

enableAutoUnmount(afterEach);
afterEach(() => {
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

describe('UiModal', () => {
  it('renders into body as a labelled modal dialog and focuses the first focusable', async () => {
    const host = modalHost();
    await openFromTrigger();
    const d = dialog();
    expect(d?.getAttribute('role')).toBe('dialog');
    expect(document.getElementById(d?.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Edit target');
    expect(document.activeElement?.id).toBe('first');
    host.w.unmount();
  });

  it('Tab and Shift+Tab wrap inside the dialog', async () => {
    const host = modalHost({ hideClose: true });
    await openFromTrigger();
    const last = document.getElementById('last');
    last?.focus();
    key(last as Element, 'Tab');
    expect(document.activeElement?.id).toBe('first');
    key(document.activeElement as Element, 'Tab', true);
    expect(document.activeElement?.id).toBe('last');
    host.w.unmount();
  });

  it('Escape closes, emits close, unlocks scroll and returns focus to the trigger', async () => {
    const host = modalHost();
    const trigger = await openFromTrigger();
    expect(document.body.style.overflow).toBe('hidden');
    key(document.activeElement as Element, 'Escape');
    await flushPromises();
    expect(host.open.value).toBe(false);
    expect(host.closes.value).toBe(1);
    expect(dialog()).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
    host.w.unmount();
  });

  it('backdrop press closes; persistent ignores Escape and backdrop and has no close button', async () => {
    const host = modalHost();
    await openFromTrigger();
    document.body.querySelector('.jv-modal')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await nextTick();
    expect(host.open.value).toBe(false);
    host.w.unmount();

    const sticky = modalHost({ persistent: true });
    await openFromTrigger();
    expect(dialog()?.querySelector('button[aria-label="Close"]')).toBeNull();
    key(document.activeElement as Element, 'Escape');
    document.body.querySelector('.jv-modal')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await nextTick();
    expect(sticky.open.value).toBe(true);
    sticky.w.unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('with nothing else to focus, the Close button gets focus', async () => {
    const w = mount(
      defineComponent({ setup: () => () => h(UiModal, { open: true, title: 'Info' }, () => h('p', 'Read only')) }),
      { attachTo: document.body },
    );
    await flushPromises();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close');
    w.unmount();
  });

  it('data-autofocus wins over the first focusable', async () => {
    const open = ref(true);
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(UiModal, { open: open.value, title: 'T', hideClose: true }, () => [
            h('input', { id: 'a' }),
            h('button', { id: 'b', 'data-autofocus': '' }, 'Go'),
          ]),
      }),
      { attachTo: document.body },
    );
    await flushPromises();
    expect(document.activeElement?.id).toBe('b');
    w.unmount();
  });
});

describe('UiDrawer', () => {
  it('is a modal dialog on the chosen side and closes on Escape', async () => {
    const open = ref(true);
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(
            UiDrawer,
            { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'Filters', side: 'left' },
            () => h('input', { id: 'f' }),
          ),
      }),
      { attachTo: document.body },
    );
    await flushPromises();
    expect(dialog()?.classList.contains('ui-drawer__panel--left')).toBe(true);
    expect(document.activeElement?.id).toBe('f');
    key(document.activeElement as Element, 'Escape');
    await flushPromises();
    expect(open.value).toBe(false);
    w.unmount();
  });
});

describe('UiConfirmDialog', () => {
  function confirmHost(danger: boolean) {
    const open = ref(true);
    const events: string[] = [];
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(UiConfirmDialog, {
            open: open.value,
            'onUpdate:open': (v: boolean) => (open.value = v),
            title: 'Delete schedule?',
            message: 'This cannot be undone.',
            confirmLabel: 'Delete',
            danger,
            onConfirm: () => events.push('confirm'),
            onCancel: () => events.push('cancel'),
          }),
      }),
      { attachTo: document.body },
    );
    return { w, open, events };
  }

  it('danger: an alertdialog that focuses Cancel first', async () => {
    const { w } = confirmHost(true);
    await flushPromises();
    expect(dialog()?.getAttribute('role')).toBe('alertdialog');
    expect(document.activeElement?.textContent.trim()).toBe('Cancel');
    w.unmount();
  });

  it('non-danger focuses Confirm; confirm and cancel emit, cancel closes', async () => {
    const { w, open, events } = confirmHost(false);
    await flushPromises();
    expect(document.activeElement?.textContent.trim()).toBe('Delete');
    (document.activeElement as HTMLElement).click();
    expect(events).toEqual(['confirm']);
    const cancel = [...(dialog()?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === 'Cancel');
    cancel?.click();
    await flushPromises();
    expect(events).toEqual(['confirm', 'cancel']);
    expect(open.value).toBe(false);
    w.unmount();
  });

  it('Escape counts as cancel', async () => {
    const { w, events } = confirmHost(true);
    await flushPromises();
    key(document.activeElement as Element, 'Escape');
    await flushPromises();
    expect(events).toEqual(['cancel']);
    w.unmount();
  });
});
