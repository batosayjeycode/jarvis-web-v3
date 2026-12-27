<script setup lang="ts">
// Page bar (legacy bradcrumb.vue): breadcrumbs, country switcher, user menu.
import { computed, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { UiIcon } from '@/ui/primitives';

const session = useSessionStore();
const route = useRoute();

const breadcrumbs = computed(() => route.meta.breadcrumb ?? []);
const activeCountryName = computed(
  () =>
    session.countries.find((c) => c.code === session.state.activeCountry)?.name ?? session.state.activeCountry ?? '',
);
const userName = computed(() => {
  const { name, email } = session.state.user ?? {};
  return typeof name === 'string' && name ? name : typeof email === 'string' ? email : '';
});
const avatarUrl = computed(() => {
  const url = session.state.user?.['user_profile_picture'];
  return typeof url === 'string' && url ? url : null;
});

const openMenu = ref<'country' | 'user' | null>(null);
const toggle = (menu: 'country' | 'user'): void => {
  openMenu.value = openMenu.value === menu ? null : menu;
};
const close = (): void => {
  openMenu.value = null;
};

async function chooseCountry(code: string): Promise<void> {
  close();
  if (code !== session.state.activeCountry) await session.switchCountry(code);
}
</script>

<template>
  <div class="jv-topbar" @keydown.esc="close">
    <nav class="jv-topbar__crumbs" aria-label="Breadcrumb">
      <ol>
        <li v-for="(crumb, idx) in breadcrumbs" :key="idx">
          <RouterLink v-if="crumb.link" :to="crumb.link">{{ crumb.name }}</RouterLink>
          <span v-else :aria-current="idx === breadcrumbs.length - 1 ? 'page' : undefined">{{ crumb.name }}</span>
        </li>
      </ol>
    </nav>

    <div class="jv-topbar__actions">
      <div v-if="session.countries.length" class="jv-topbar__popover">
        <button
          type="button"
          class="jv-topbar__country"
          aria-haspopup="menu"
          :aria-expanded="openMenu === 'country'"
          @click="toggle('country')"
        >
          <UiIcon name="globe" class="jv-topbar__globe" />
          <span>{{ activeCountryName }}</span>
          <UiIcon name="chevron-down" class="jv-topbar__caret" />
        </button>
        <ul v-if="openMenu === 'country'" class="jv-menu jv-topbar__menu" role="menu">
          <li v-for="c in session.countries" :key="c.code" role="none">
            <button
              type="button"
              role="menuitem"
              class="jv-menu__item"
              :aria-current="c.code === session.state.activeCountry"
              @click="chooseCountry(c.code)"
            >
              {{ c.name }}
            </button>
          </li>
        </ul>
      </div>

      <div class="jv-topbar__popover">
        <button
          type="button"
          class="jv-topbar__avatar"
          aria-haspopup="menu"
          :aria-expanded="openMenu === 'user'"
          :aria-label="`Account menu for ${userName}`"
          @click="toggle('user')"
        >
          <img v-if="avatarUrl" :src="avatarUrl" alt="" width="32" height="32" />
          <UiIcon v-else name="user" />
        </button>
        <ul v-if="openMenu === 'user'" class="jv-menu jv-topbar__menu" role="menu">
          <li role="none">
            <RouterLink
              v-if="!session.state.isChangePassword"
              to="/profile"
              role="menuitem"
              class="jv-menu__item"
              @click="close"
            >
              <UiIcon name="user" />
              <span>Profile</span>
            </RouterLink>
          </li>
          <li role="none">
            <button type="button" role="menuitem" class="jv-menu__item" @click="session.logout()">
              <UiIcon name="logout" />
              <span>Logout</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.jv-topbar {
  display: flex;
  flex: 1;
  gap: var(--jv-space-4);
  align-items: center;
  min-width: 0; // may shrink to the space beside the logo instead of widening the page
  height: 100%;
  padding: 0 var(--jv-space-5);
  background: var(--jv-color-bg-page-bar);

  @include bp.down(laptop) {
    padding: 0 var(--jv-space-3);
  }

  // Very narrow phones: the logo, country and account buttons fill the bar; the breadcrumb has no room.
  @media (width < 400px) {
    gap: var(--jv-space-2);
    padding: 0 var(--jv-space-2);
  }
}

.jv-topbar__crumbs {
  flex: 1;
  min-width: 0;

  @media (width < 400px) {
    display: none;
  }

  ol {
    display: flex;
    flex-wrap: wrap;
    gap: var(--jv-space-1) 0;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--jv-font-size-xs);
    text-transform: uppercase;
  }

  li {
    color: var(--jv-color-crumb);
  }

  li + li::before {
    padding: 0 var(--jv-space-2);
    content: '›';
  }

  a {
    color: var(--jv-color-crumb);
  }

  li:last-child:not(:first-child) span {
    color: var(--jv-color-crumb-current);
    font-weight: 600;
  }
}

.jv-topbar__actions {
  display: flex;
  flex: none;
  margin-left: auto; // stays right-aligned when the breadcrumb is hidden
  gap: var(--jv-space-2);
  align-items: center;
}

.jv-topbar__popover {
  position: relative;
}

.jv-topbar__menu {
  top: calc(100% + var(--jv-space-1));
  right: 0;
}

.jv-topbar__country {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--jv-color-border);
  border-radius: 999px;
  background: var(--jv-color-bg-surface);
  color: var(--jv-color-text-control);
  font: inherit;
  font-size: var(--jv-font-size-sm);
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color var(--jv-motion-fast),
    border-color var(--jv-motion-fast);

  &:hover,
  &[aria-expanded='true'] {
    border-color: var(--jv-color-border-strong);
    background: var(--jv-color-bg-subtle);
  }

  &:focus-visible {
    outline: 2px solid var(--jv-color-focus-ring);
    outline-offset: 2px;
  }
}

.jv-topbar__globe {
  @media (width < 400px) {
    display: none;
  }
}

.jv-topbar__caret {
  opacity: 0.6;
  transition: transform var(--jv-motion-fast);

  [aria-expanded='true'] > & {
    transform: rotate(180deg);
  }
}

.jv-topbar__avatar {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--jv-color-border);
  border-radius: 50%;
  background: var(--jv-color-bg-surface);
  color: var(--jv-color-text-control);
  cursor: pointer;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
</style>
