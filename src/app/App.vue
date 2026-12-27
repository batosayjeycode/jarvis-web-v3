<script setup lang="ts">
// Legacy App.vue switch (spec 01 §3): booting → loading; logged in → shell + page; else the login
// form on the same URL (there is no /login route, so bookmarks keep working).
import { LoginPage } from '@/features/auth';
import { useSessionStore } from '@/app/session';
import AppShell from './shell/AppShell.vue';
import { UiErrorBoundary, UiToastRegion } from '@/ui/primitives';
import { RouterView, useRoute } from 'vue-router';

const session = useSessionStore();
const route = useRoute();
</script>

<template>
  <div v-if="session.state.meLoading" class="jv-boot" role="status" aria-live="polite">
    <span class="jv-visually-hidden">Loading Jarvis…</span>
    <div class="jv-boot__header jv-skeleton"></div>
    <div class="jv-boot__body">
      <div class="jv-boot__sidebar"></div>
      <div class="jv-boot__content">
        <div class="jv-skeleton jv-boot__line"></div>
        <div class="jv-skeleton jv-boot__block"></div>
      </div>
    </div>
  </div>
  <AppShell v-else-if="session.state.loggedin">
    <UiErrorBoundary :reset-key="route.path">
      <RouterView />
    </UiErrorBoundary>
  </AppShell>
  <LoginPage v-else :on-login="session.login" />
  <UiToastRegion :toasts="session.toasts" @dismiss="session.dismissToast" />
</template>

<style scoped lang="scss">
// Boot skeleton shaped like the shell (roadmap: no blank spinner while `me` loads).
.jv-boot__header {
  height: var(--jv-header-height);
  border-radius: 0;
}

.jv-boot__body {
  display: flex;
  height: calc(100vh - var(--jv-header-height));
}

.jv-boot__sidebar {
  width: var(--jv-sidebar-width);
  background: var(--jv-color-nav-bg);
}

.jv-boot__content {
  display: grid;
  flex: 1;
  align-content: start;
  gap: var(--jv-space-4);
  padding: var(--jv-space-4);
}

.jv-boot__line {
  width: 40%;
  height: 20px;
}

.jv-boot__block {
  height: 240px;
}
</style>
