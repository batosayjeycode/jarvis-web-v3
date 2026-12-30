<script setup lang="ts">
// Application shell (legacy dashboard.vue): dark sidebar on the left, page bar on top of the grey content area.
// From 992 px the sidebar is a full-height column with the logo at its top (wordmark when open, mark on the icon
// rail). Below 992 px the header carries the menu button and logo, and the sidebar becomes a toggled drawer.
// From 992 px the sidebar can be pinned (always open, the page beside it) or unpinned (a 64 px icon rail that
// opens over the page while the pointer or keyboard focus is inside it). The choice is kept on the device.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { preferenceStorage } from '@/platform/auth';
import { RouterLink, useRoute } from 'vue-router';
import { useSessionStore } from '@/app/session';
import AppSidebar from './AppSidebar.vue';
import AppTopBar from './AppTopBar.vue';
import { providePageIcon, UiIcon } from '@/ui/primitives';
import { menuIcon, type MenuNode } from '@/features/navigation';
import TimeoutDialog from './TimeoutDialog.vue';
import { ExportTray } from '@/app/export';

const session = useSessionStore();
const route = useRoute();
const drawerOpen = ref(false);

// Page headers show the icon of the top-level sidebar menu holding the current page (as the sidebar marks it).
const here = (r: string | undefined): boolean => !!r && route.path === r.split('?')[0];
const holds = (node: MenuNode): boolean => here(node.route) || (node.childrens ?? []).some(holds);
providePageIcon(() => {
  const menu = session.sidebar.find(holds);
  return menu ? menuIcon(menu.icon) : null;
});

// Pinned by default: the full sidebar, as in legacy.
const pinned = ref(preferenceStorage.getSidebarPinned() ?? true);
const hovered = ref(false);
const focused = ref(false);
const expanded = computed(() => pinned.value || hovered.value || focused.value);
const showSidebar = computed(() => !session.state.isChangePassword);

// Pin and icon rail exist from laptop width (breakpoints.scss); below it the drawer always shows full labels.
const DESKTOP_QUERY = '(min-width: 992px)';
const desktopList = typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP_QUERY) : null;
const isDesktop = ref(desktopList?.matches ?? true);
const onDesktopChange = (e: MediaQueryListEvent): void => {
  isDesktop.value = e.matches;
};
desktopList?.addEventListener('change', onDesktopChange);

/** Delays so a pointer just passing over the rail does not open it, and a brief exit does not close it. */
const OPEN_DELAY = 120;
const CLOSE_DELAY = 250;
let timer: ReturnType<typeof setTimeout> | undefined;
const later = (ms: number, fn: () => void): void => {
  clearTimeout(timer);
  timer = setTimeout(fn, ms);
};
const onEnter = (): void => {
  later(OPEN_DELAY, () => (hovered.value = true));
};
const onLeave = (): void => {
  later(CLOSE_DELAY, () => (hovered.value = false));
};
// Keyboard focus opens the rail; focus from a click does not (the pointer already decides, and a clicked link
// or the pin button would otherwise keep it open after the pointer leaves).
let pointerDown = false;
const onPointerDown = (): void => {
  pointerDown = true;
};
const onFocusIn = (): void => {
  if (pointerDown) {
    pointerDown = false;
    focused.value = false;
    return;
  }
  focused.value = true;
};
const onFocusOut = (e: FocusEvent): void => {
  const next = e.relatedTarget as Node | null;
  if (!next || !(e.currentTarget as HTMLElement).contains(next)) focused.value = false;
};
const togglePin = (): void => {
  pinned.value = !pinned.value;
  preferenceStorage.setSidebarPinned(pinned.value);
};
onBeforeUnmount(() => {
  clearTimeout(timer);
  desktopList?.removeEventListener('change', onDesktopChange);
});

// Legacy breadcrumb `syncCountryCode`: on mount and on every route change. Waits while a
// navigation is in flight: the shell mounts at login, when the first navigation may still be
// pending, and a rewrite of the stale route would cancel it (e.g. the forced /change-password).
watch(
  () => [route.fullPath, session.navigating] as const,
  ([, navigating]) => {
    if (!navigating) session.syncCountryWithRoute(route);
  },
  { immediate: true },
);
</script>

<template>
  <div class="jv-shell" :class="{ 'is-drawer-open': drawerOpen, 'has-sidebar': showSidebar }">
    <aside
      v-if="showSidebar"
      class="jv-shell__sidebar"
      :class="{ 'is-pinned': pinned, 'is-expanded': expanded }"
      @mouseenter="onEnter"
      @mouseleave="onLeave"
      @pointerdown="onPointerDown"
      @focusin="onFocusIn"
      @focusout="onFocusOut"
    >
      <div class="jv-shell__panel">
        <div class="jv-shell__side-brand">
          <RouterLink to="/" class="jv-shell__home" aria-label="Sociolla Jarvis home">
            <img class="jv-shell__wordmark" src="/img/sociolla-logo-white.png" alt="" height="25" />
            <img class="jv-shell__mark" src="/img/sociolla-mark-white.png" alt="" width="26" height="26" />
          </RouterLink>
          <!-- Only on the open sidebar: hidden (and out of the tab order) on the icon rail. -->
          <button
            v-if="isDesktop"
            type="button"
            class="jv-shell__pin"
            :class="{ 'is-pinned': pinned }"
            :aria-pressed="pinned"
            aria-label="Pin sidebar"
            :title="pinned ? 'Unpin sidebar: collapse to icons' : 'Pin sidebar: keep it open'"
            @click="togglePin"
          >
            <UiIcon name="pin" :size="18" />
          </button>
        </div>
        <div class="jv-shell__nav">
          <AppSidebar :items="session.sidebar" :collapsed="isDesktop && !expanded" @navigate="drawerOpen = false" />
        </div>
      </div>
    </aside>

    <div class="jv-shell__main">
      <header class="jv-shell__header">
        <div class="jv-shell__brand">
          <button
            v-if="showSidebar"
            type="button"
            class="jv-shell__drawer-toggle"
            :aria-label="drawerOpen ? 'Close menu' : 'Open menu'"
            :aria-expanded="drawerOpen"
            @click="drawerOpen = !drawerOpen"
          >
            <UiIcon :name="drawerOpen ? 'close' : 'menu'" />
          </button>
          <RouterLink to="/" class="jv-shell__logo">
            <img src="/img/sociolla-logo-white.png" alt="Sociolla Jarvis home" height="25" />
          </RouterLink>
        </div>
        <AppTopBar />
      </header>
      <main id="main" class="jv-shell__content" tabindex="-1">
        <slot />
      </main>
    </div>

    <TimeoutDialog />
    <ExportTray />
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.jv-shell {
  display: flex;
  height: 100vh;
}

.jv-shell__main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.jv-shell__header {
  position: relative;
  z-index: var(--jv-z-header);
  display: flex;
  flex: none;
  height: var(--jv-header-height);
  background: var(--jv-color-bg-surface);
  // Hairline edge plus a faint, wide shadow (v3; legacy used the card shadow).
  box-shadow:
    0 1px 0 var(--jv-color-border),
    0 6px 16px -12px color-mix(in srgb, var(--jv-color-text-strong) 25%, transparent);
}

// Header brand: always below laptop width; on desktop only when there is no sidebar (forced password change).
.jv-shell__brand {
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
  width: var(--jv-sidebar-width);
  padding: 0 var(--jv-space-4) 0 var(--jv-space-5);
  background: var(--jv-color-nav-brand-bg);

  @include bp.up(laptop) {
    .has-sidebar & {
      display: none;
    }
  }

  @include bp.down(laptop) {
    width: auto;
    padding-left: var(--jv-space-3);
  }
}

.jv-shell__drawer-toggle {
  display: none;
  padding: var(--jv-space-1);
  border: 0;
  background: none;
  color: var(--jv-color-nav-text);
  cursor: pointer;

  @include bp.down(laptop) {
    display: inline-flex;
  }
}

.jv-shell__logo img {
  display: block;
  height: 25px;
}

.jv-shell__sidebar {
  position: relative;
  flex: none;
  width: var(--jv-sidebar-width);
  z-index: var(--jv-z-sidebar);

  // Desktop: unpinned keeps a narrow rail in the layout; the panel inside widens over the page when expanded,
  // above the page bar too.
  @include bp.up(laptop) {
    z-index: calc(var(--jv-z-header) + 1);
    transition: width var(--jv-motion-base) ease;

    &:not(.is-pinned) {
      width: var(--jv-sidebar-width-collapsed);
    }
  }

  @include bp.down(laptop) {
    position: fixed;
    top: var(--jv-header-height);
    bottom: 0;
    left: 0;
    transform: translateX(-100%);
    transition: transform var(--jv-motion-base);

    .is-drawer-open & {
      transform: none;
    }
  }
}

.jv-shell__panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background: var(--jv-color-nav-bg);

  @include bp.up(laptop) {
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--jv-sidebar-width-collapsed);
    transition:
      width var(--jv-motion-base) ease,
      box-shadow var(--jv-motion-base) ease;

    .is-expanded > & {
      width: var(--jv-sidebar-width);
    }

    // Open over the page (unpinned): a shadow separates it from the content underneath.
    .is-expanded:not(.is-pinned) > & {
      box-shadow: var(--jv-shadow-overlay);
    }
  }
}

// Sidebar brand row (desktop): home link (wordmark when open, mark on the icon rail; they cross-fade) and the
// pin button, shown only while the sidebar is open.
.jv-shell__side-brand {
  position: relative;
  display: none;
  flex: none;
  height: var(--jv-header-height);
  background: var(--jv-color-nav-brand-bg);

  @include bp.up(laptop) {
    display: block;
  }
}

.jv-shell__home {
  position: absolute;
  inset: 0 64px 0 0;

  .jv-shell__sidebar:not(.is-expanded) & {
    inset: 0;
  }

  img {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    transition: opacity var(--jv-motion-base);
  }

  &:focus-visible {
    outline-offset: -2px;
  }
}

.jv-shell__pin {
  position: absolute;
  top: 50%;
  right: var(--jv-space-3);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: var(--jv-radius-md);
  background: none;
  color: var(--jv-color-nav-text);
  cursor: pointer;
  transform: translateY(-50%);
  transition:
    opacity var(--jv-motion-base),
    visibility 0s,
    background-color var(--jv-motion-fast),
    color var(--jv-motion-fast);

  .ui-icon {
    transform: rotate(45deg);
    transition: transform var(--jv-motion-base);
  }

  &:hover {
    background: var(--jv-color-nav-bg-hover);
    color: var(--jv-color-nav-text-active);
  }

  &.is-pinned {
    color: var(--jv-color-nav-text-active);

    .ui-icon {
      transform: none;
    }
  }

  &:focus-visible {
    outline-offset: -2px;
  }

  // Hidden on the rail: fades out, then leaves the tab order and the accessibility tree.
  .jv-shell__sidebar:not(.is-expanded) & {
    visibility: hidden;
    opacity: 0;
    transition:
      opacity var(--jv-motion-base),
      visibility 0s linear var(--jv-motion-base);
  }
}

.jv-shell__wordmark {
  left: var(--jv-space-5);
  height: 25px;

  .jv-shell__sidebar:not(.is-expanded) & {
    opacity: 0;
  }
}

.jv-shell__mark {
  // Centred on the 64 px rail, where the menu icons sit.
  left: calc((var(--jv-sidebar-width-collapsed) - 26px) / 2);
  opacity: 0;

  .jv-shell__sidebar:not(.is-expanded) & {
    opacity: 1;
  }
}

.jv-shell__nav {
  flex: 1;
  min-height: 0;
}

@media (prefers-reduced-motion: reduce) {
  .jv-shell__sidebar,
  .jv-shell__panel,
  .jv-shell__home img,
  .jv-shell__pin,
  .jv-shell__pin .ui-icon {
    transition: none;
  }
}

.jv-shell__content {
  // The positioning container for absolute content (screen-reader-only labels in tables and pagination): without
  // it they are placed against the page, which then scrolls past the one-screen shell and leaves empty space below.
  position: relative;
  flex: 1;
  min-height: 0;
  padding: var(--jv-space-4);
  overflow-y: auto;
  background: var(--jv-color-bg-app);

  &:focus {
    outline: 0;
  }

  // Same breathing room on every page: 12px on phones and tablets (legacy 0), 16px laptop, 24px desktop.
  @include bp.down(laptop) {
    padding: var(--jv-space-3);
  }

  @include bp.up(desktop) {
    padding: var(--jv-space-5);
  }
}

// Print the page alone: no sidebar, top bar or tray, and the content flows over as many sheets as it needs.
@media print {
  .jv-shell {
    display: block;
    height: auto;
  }

  .jv-shell__sidebar,
  .jv-shell__header {
    display: none;
  }

  .jv-shell__content {
    padding: 0;
    overflow: visible;
    background: none;
  }
}
</style>
