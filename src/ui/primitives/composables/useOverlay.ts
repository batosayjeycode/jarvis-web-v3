// Shared modal behaviour for UiModal and UiDrawer (WAI-ARIA APG dialog): focus moves in on open and
// back on close, Tab stays inside, Escape closes unless persistent, the page behind does not scroll.
import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue';

const FOCUSABLE = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export const focusableIn = (root: HTMLElement): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[inert]') && !el.hidden);

let scrollLocks = 0;
let savedOverflow = '';
function lockScroll(): void {
  if (scrollLocks++ === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
}
function unlockScroll(): void {
  if (scrollLocks > 0 && --scrollLocks === 0) document.body.style.overflow = savedOverflow;
}

export interface OverlayOptions {
  /** Escape and backdrop clicks do nothing. */
  persistent: () => boolean;
  close: () => void;
  /**
   * Element to focus first. Default: `[data-autofocus]`, else the first focusable that is not the
   * close button (`data-overlay-close`), else the close button, else the panel.
   */
  initialFocus?: () => HTMLElement | null | undefined;
}

export interface OverlayHandlers {
  onKeydown: (event: KeyboardEvent) => void;
  onBackdrop: () => void;
}

export function useOverlay(
  open: Ref<boolean>,
  panel: Ref<HTMLElement | null>,
  options: OverlayOptions,
): OverlayHandlers {
  let returnTo: HTMLElement | null = null;
  let locked = false;

  async function activate(): Promise<void> {
    returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockScroll();
    locked = true;
    await nextTick();
    const root = panel.value;
    if (!root) return;
    const target =
      options.initialFocus?.() ??
      root.querySelector<HTMLElement>('[data-autofocus]') ??
      focusableIn(root).find((el) => !el.closest('[data-overlay-close]')) ??
      focusableIn(root)[0] ??
      root;
    target.focus();
  }

  function deactivate(): void {
    if (locked) unlockScroll();
    locked = false;
    const target = returnTo;
    returnTo = null;
    if (target?.isConnected) target.focus();
  }

  watch(
    open,
    (isOpen, wasOpen) => {
      if (isOpen) void activate();
      else if (wasOpen) deactivate();
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    if (open.value) deactivate();
  });

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (!options.persistent()) options.close();
      return;
    }
    if (event.key !== 'Tab' || !panel.value) return;
    const items = focusableIn(panel.value);
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel.value)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onBackdrop(): void {
    if (!options.persistent()) options.close();
  }

  return { onKeydown, onBackdrop };
}
