<script setup lang="ts">
// Application shell (legacy dashboard.vue): dark brand block + page bar on top, dark sidebar on
// the left, grey content area. Below 992 px the sidebar becomes a toggled drawer.
// From 992 px the sidebar can be pinned (always open, the page beside it) or unpinned (a 64 px icon rail that
// opens over the page while the pointer or keyboard focus is inside it). The choice is kept on the device.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { preferenceStorage } from '@/platform/auth';
import { RouterLink, useRoute } from 'vue-router';
import { useSessionStore } from '@/app/session';
import AppSidebar from './AppSidebar.vue';
import AppTopBar from './AppTopBar.vue';
import { UiIcon } from '@/ui/primitives';
import TimeoutDialog from './TimeoutDialog.vue';

const session = useSessionStore();
const route = useRoute();
const drawerOpen = ref(false);

// Pinned by default: the full sidebar, as in legacy.
const pinned = ref(preferenceStorage.getSidebarPinned() ?? true);
const hovered = ref(false);
const focused = ref(false);
const expanded = computed(() => pinned.value || hovered.value || focused.value);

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
  <div class="jv-shell" :class="{ 'is-drawer-open': drawerOpen }">
    <header class="jv-shell__header">
      <div class="jv-shell__brand">
        <button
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

    <div class="jv-shell__body">
      <aside
        v-if="!session.state.isChangePassword"
        class="jv-shell__sidebar"
        :class="{ 'is-pinned': pinned, 'is-expanded': expanded }"
        @mouseenter="onEnter"
        @mouseleave="onLeave"
        @pointerdown="onPointerDown"
        @focusin="onFocusIn"
        @focusout="onFocusOut"
      >
        <div class="jv-shell__panel">
          <AppSidebar
            :items="session.sidebar"
            :collapsed="isDesktop && !expanded"
            :pinnable="isDesktop"
            :pinned="pinned"
            @navigate="drawerOpen = false"
            @toggle-pin="togglePin"
          />
        </div>
      </aside>
      <main id="main" class="jv-shell__content" tabindex="-1">
        <slot />
      </main>
    </div>

    <TimeoutDialog />
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.jv-shell {
  min-height: 100vh;
}

.jv-shell__header {
  position: relative;
  z-index: var(--jv-z-header);
  display: flex;
  height: var(--jv-header-height);
  background: var(--jv-color-bg-surface);
  box-shadow: var(--jv-shadow-sm);
}

.jv-shell__brand {
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
  width: var(--jv-sidebar-width);
  padding: 0 var(--jv-space-4) 0 var(--jv-space-5);
  background: var(--jv-color-nav-brand-bg);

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
  height: 25px;
}

.jv-shell__body {
  display: flex;
  height: calc(100vh - var(--jv-header-height));
}

.jv-shell__sidebar {
  position: relative;
  flex: none;
  width: var(--jv-sidebar-width);
  z-index: var(--jv-z-sidebar);

  // Desktop: unpinned keeps a narrow rail in the layout; the panel inside widens over the page when expanded.
  @include bp.up(laptop) {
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
  height: 100%;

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

@media (prefers-reduced-motion: reduce) {
  .jv-shell__sidebar,
  .jv-shell__panel {
    transition: none;
  }
}

.jv-shell__content {
  flex: 1;
  min-width: 0;
  padding: var(--jv-space-4);
  overflow-y: auto;
  background: var(--jv-color-bg-app);

  &:focus {
    outline: 0;
  }

  @include bp.down(laptop) {
    padding: 0;
  }
}
</style>
