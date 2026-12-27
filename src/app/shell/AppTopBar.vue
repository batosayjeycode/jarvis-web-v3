<script setup lang="ts">
// Page bar (legacy bradcrumb.vue): breadcrumbs, country switcher, user menu. v3 look: white bar, quiet
// breadcrumb with chevrons, tinted country pill, account chip (photo or initials, name on wide screens).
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
const initials = computed(() => {
  const words = userName.value.split(/[\s@._-]+/).filter(Boolean);
  return (
    (words[0]?.[0] ?? '') + (words.length > 1 && !userName.value.includes('@') ? (words[1]?.[0] ?? '') : '')
  ).toUpperCase();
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
          <UiIcon v-if="idx > 0" name="chevron-right" :size="14" class="jv-topbar__sep" />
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
          <UiIcon name="chevron-down" :size="14" class="jv-topbar__caret" />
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

      <span class="jv-topbar__divider" aria-hidden="true" />

      <div class="jv-topbar__popover">
        <button
          type="button"
          class="jv-topbar__account"
          aria-haspopup="menu"
          :aria-expanded="openMenu === 'user'"
          @click="toggle('user')"
        >
          <span class="jv-topbar__avatar" aria-hidden="true">
            <img v-if="avatarUrl" :src="avatarUrl" alt="" width="30" height="30" />
            <span v-else-if="initials">{{ initials }}</span>
            <UiIcon v-else name="user" :size="16" />
          </span>
          <!-- Accessible name "Account menu for <name>", built from the visible name (voice control says what it sees). -->
          <span class="jv-visually-hidden">Account menu for </span>
          <span class="jv-topbar__name">{{ userName }}</span>
          <UiIcon name="chevron-down" :size="14" class="jv-topbar__caret jv-topbar__account-caret" />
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

$brand: var(--jv-hero-brand);

@function fade($color, $amount) {
  @return color-mix(in srgb, #{$color} #{$amount}, transparent);
}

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

// ---- Breadcrumb: one line, earlier steps quiet, the current page strong; a long trail ends in "…".
.jv-topbar__crumbs {
  flex: 1;
  min-width: 0;

  @media (width < 400px) {
    display: none;
  }

  ol {
    display: flex;
    align-items: center;
    margin: 0;
    padding: 0;
    overflow: hidden;
    list-style: none;
    font-size: var(--jv-font-size-sm);
    white-space: nowrap;
  }

  li {
    display: flex;
    flex: none;
    align-items: center;
    color: var(--jv-color-crumb);

    &:last-child {
      flex: 0 1 auto;
      min-width: 0;

      > span,
      > a {
        overflow: hidden;
        text-overflow: ellipsis;
      }
    }
  }

  a {
    padding: 2px 4px;
    margin: 0 -4px;
    border-radius: 6px;
    color: var(--jv-color-crumb);
    text-decoration: none;
    transition:
      color var(--jv-motion-fast),
      background-color var(--jv-motion-fast);

    &:hover {
      background: fade(var(--jv-hero-lilac), 18%);
      color: var(--jv-color-text-strong);
    }
  }

  li:last-child > span {
    color: var(--jv-color-crumb-current);
    font-weight: 600;
  }
}

.jv-topbar__sep {
  flex: none;
  margin: 0 6px;
  color: var(--jv-color-border-strong);
}

// ---- Actions
.jv-topbar__actions {
  display: flex;
  flex: none;
  gap: var(--jv-space-3);
  align-items: center;
  margin-left: auto; // stays right-aligned when the breadcrumb is hidden

  @media (width < 400px) {
    gap: var(--jv-space-2);
  }
}

.jv-topbar__popover {
  position: relative;
}

.jv-topbar__menu {
  top: calc(100% + 6px);
  right: 0;
  min-width: 180px;
}

.jv-topbar__country {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  height: 34px;
  padding: 0 10px 0 12px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: fade(var(--jv-hero-lilac), 16%);
  color: var(--jv-color-text-strong);
  font: inherit;
  font-size: var(--jv-font-size-sm);
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color var(--jv-motion-fast),
    border-color var(--jv-motion-fast);

  &:hover,
  &[aria-expanded='true'] {
    border-color: fade($brand, 35%);
    background: fade(var(--jv-hero-lilac), 26%);
  }

  &:focus-visible {
    outline: 2px solid var(--jv-color-focus-ring);
    outline-offset: 2px;
  }
}

.jv-topbar__globe {
  color: $brand;

  @media (width < 400px) {
    display: none;
  }
}

.jv-topbar__caret {
  color: var(--jv-color-text-muted);
  transition: transform var(--jv-motion-fast);

  [aria-expanded='true'] > & {
    transform: rotate(180deg);
  }
}

.jv-topbar__divider {
  width: 1px;
  height: 24px;
  background: var(--jv-color-border);

  @include bp.down(tablet) {
    display: none;
  }
}

// Account chip: avatar alone on small screens; avatar, name and caret from laptop width.
.jv-topbar__account {
  display: inline-flex;
  gap: var(--jv-space-2);
  align-items: center;
  height: 38px;
  padding: 3px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: none;
  color: var(--jv-color-text-strong);
  font: inherit;
  cursor: pointer;
  transition:
    background-color var(--jv-motion-fast),
    border-color var(--jv-motion-fast);

  &:hover,
  &[aria-expanded='true'] {
    border-color: var(--jv-color-border);
    background: var(--jv-color-bg-subtle);
  }

  &:focus-visible {
    outline: 2px solid var(--jv-color-focus-ring);
    outline-offset: 2px;
  }

  @include bp.up(laptop) {
    padding-right: 10px;
  }
}

.jv-topbar__avatar {
  display: grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  overflow: hidden;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--jv-hero-ink-2), #{$brand});
  box-shadow:
    0 0 0 2px var(--jv-color-bg-surface),
    0 0 0 3px fade($brand, 30%);
  color: var(--jv-hero-text);
  font-size: var(--jv-font-size-xs);
  font-weight: 700;
  letter-spacing: 0.02em;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.jv-topbar__account-caret {
  @include bp.down(laptop) {
    display: none;
  }
}

.jv-topbar__name {
  // Below laptop only the avatar shows; the name stays for screen readers (visually hidden, not display: none).
  @include bp.down(laptop) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  max-width: 160px;
  overflow: hidden;
  font-size: var(--jv-font-size-sm);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .jv-topbar__caret {
    transition: none;
  }
}
</style>
