<script setup lang="ts">
// Application shell (legacy dashboard.vue): dark brand block + page bar on top, dark sidebar on
// the left, grey content area. Below 992 px the sidebar becomes a toggled drawer.
import { ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useSessionStore } from '@/app/session';
import AppSidebar from './AppSidebar.vue';
import AppTopBar from './AppTopBar.vue';
import { UiIcon } from '@/ui/primitives';
import TimeoutDialog from './TimeoutDialog.vue';

const session = useSessionStore();
const route = useRoute();
const drawerOpen = ref(false);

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
      <aside v-if="!session.state.isChangePassword" class="jv-shell__sidebar">
        <AppSidebar :items="session.sidebar" @navigate="drawerOpen = false" />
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
  flex: none;
  width: var(--jv-sidebar-width);
  z-index: var(--jv-z-sidebar);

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
