<script setup lang="ts">
// Sidebar (legacy dashboard.vue .sidebar-dashboard): top-level menus with an icon; groups expand on click; leaves
// link to their route (routes not rebuilt yet open in the legacy app through LegacyRedirect).
// `collapsed` shows the icon rail only: labels stay in the DOM (screen readers still read them) but are hidden,
// and open groups are hidden until the sidebar expands again. AppShell decides when it is collapsed.
import { reactive } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { menuIcon, type MenuNode } from '@/features/navigation';
import { UiIcon } from '@/ui/primitives';

defineProps<{
  items: readonly MenuNode[];
  collapsed?: boolean;
  /** Shows the pin button (desktop only; the drawer below laptop has none). */
  pinnable?: boolean;
  pinned?: boolean;
}>();
const emit = defineEmits<{ navigate: []; togglePin: [] }>();

const route = useRoute();
const open = reactive<Record<string, boolean>>({});
const here = (r: string | undefined): boolean => !!r && route.path === r.split('?')[0];
const isActive = (item: MenuNode): boolean => here(item.route);
/** The top-level menu holding the current page: marked in the icon rail, where its children are hidden. */
const holdsActive = (item: MenuNode): boolean =>
  isActive(item) || (item.childrens ?? []).some((c) => isActive(c) || (c.childrens ?? []).some(isActive));
const toggle = (key: string): void => {
  open[key] = !open[key];
};
</script>

<template>
  <nav class="jv-sidebar" :class="{ 'is-collapsed': collapsed }" aria-label="Main">
    <div v-if="pinnable" class="jv-sidebar__bar">
      <button
        type="button"
        class="jv-sidebar__pin"
        :class="{ 'is-pinned': pinned }"
        :aria-pressed="!!pinned"
        aria-label="Pin sidebar"
        :title="pinned ? 'Unpin sidebar: collapse to icons' : 'Pin sidebar: keep it open'"
        @click="emit('togglePin')"
      >
        <UiIcon name="pin" :size="18" />
        <span class="jv-sidebar__pin-label" aria-hidden="true">{{ pinned ? 'Pinned' : 'Pin' }}</span>
      </button>
    </div>
    <ul class="jv-sidebar__list">
      <li v-for="menu in items" :key="menu.name">
        <RouterLink
          v-if="menu.route && !menu.childrens"
          :to="menu.route"
          class="jv-sidebar__link jv-sidebar__link--top"
          :class="{ 'is-active': isActive(menu) }"
          :aria-current="isActive(menu) ? 'page' : undefined"
          @click="emit('navigate')"
        >
          <span class="jv-sidebar__icon"><UiIcon :name="menuIcon(menu.icon)" :size="18" /></span>
          <span class="jv-sidebar__label">{{ menu.name }}</span>
        </RouterLink>
        <template v-else>
          <button
            type="button"
            class="jv-sidebar__link jv-sidebar__link--top"
            :class="{ 'holds-active': holdsActive(menu) }"
            :aria-expanded="!!open[menu.name]"
            @click="toggle(menu.name)"
          >
            <span class="jv-sidebar__icon"><UiIcon :name="menuIcon(menu.icon)" :size="18" /></span>
            <span class="jv-sidebar__label">{{ menu.name }}</span>
            <UiIcon class="jv-sidebar__chevron" :name="open[menu.name] ? 'chevron-down' : 'chevron-right'" />
          </button>
          <ul v-show="open[menu.name] && !collapsed" class="jv-sidebar__list jv-sidebar__list--nested">
            <template v-for="child in menu.childrens ?? []" :key="child.name">
              <li v-if="child.show">
                <RouterLink
                  v-if="child.route"
                  :to="child.route"
                  class="jv-sidebar__link"
                  :class="{ 'is-active': isActive(child) }"
                  :aria-current="isActive(child) ? 'page' : undefined"
                  @click="emit('navigate')"
                >
                  <span class="jv-sidebar__label">{{ child.name }}</span>
                </RouterLink>
                <template v-else-if="child.childrens">
                  <button
                    type="button"
                    class="jv-sidebar__link"
                    :aria-expanded="!!open[`${menu.name}/${child.name}`]"
                    @click="toggle(`${menu.name}/${child.name}`)"
                  >
                    <span class="jv-sidebar__label">{{ child.name }}</span>
                    <UiIcon :name="open[`${menu.name}/${child.name}`] ? 'chevron-down' : 'chevron-right'" />
                  </button>
                  <ul v-show="open[`${menu.name}/${child.name}`]" class="jv-sidebar__list jv-sidebar__list--nested">
                    <template v-for="grandChild in child.childrens" :key="grandChild.name">
                      <li v-if="grandChild.show && grandChild.route">
                        <RouterLink
                          :to="grandChild.route"
                          class="jv-sidebar__link"
                          :class="{ 'is-active': isActive(grandChild) }"
                          :aria-current="isActive(grandChild) ? 'page' : undefined"
                          @click="emit('navigate')"
                        >
                          <span class="jv-sidebar__label">{{ grandChild.name }}</span>
                        </RouterLink>
                      </li>
                    </template>
                  </ul>
                </template>
              </li>
            </template>
          </ul>
        </template>
      </li>
    </ul>
  </nav>
</template>

<style scoped lang="scss">
.jv-sidebar {
  height: 100%;
  padding: var(--jv-space-2) var(--jv-space-2) var(--jv-space-3);
  overflow: hidden auto;
  background: var(--jv-color-nav-bg);
}

.jv-sidebar__bar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: var(--jv-space-1);
}

.jv-sidebar__pin {
  display: inline-flex;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: center;
  min-width: 48px;
  height: 36px;
  padding: 0 var(--jv-space-3);
  border: 0;
  border-radius: var(--jv-radius-md);
  background: none;
  color: var(--jv-color-nav-text);
  font-size: var(--jv-font-size-sm);
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--jv-motion-fast),
    color var(--jv-motion-fast);

  .ui-icon {
    flex: none;
    transition: transform var(--jv-motion-base);
    transform: rotate(45deg);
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
}

.jv-sidebar__list {
  margin: 0;
  padding: 0;
  list-style: none;

  &--nested {
    margin-left: calc(36px + var(--jv-space-3));
  }
}

.jv-sidebar__link {
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
  width: 100%;
  min-height: 48px;
  padding: 0 var(--jv-space-2);
  border: 0;
  border-radius: var(--jv-radius-md);
  background: none;
  color: var(--jv-color-nav-text);
  font-size: var(--jv-font-size-base);
  text-align: left;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--jv-motion-fast),
    color var(--jv-motion-fast);

  &:hover,
  &.is-active {
    background: var(--jv-color-nav-bg-hover);
    color: var(--jv-color-nav-text-active);
    text-decoration: none;
  }

  &:focus-visible {
    outline-offset: -2px;
  }
}

.jv-sidebar__icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: var(--jv-radius-md);
  background: var(--jv-color-nav-icon-bg);

  .holds-active &,
  .is-active & {
    color: var(--jv-color-nav-text-active);
    box-shadow: inset 0 0 0 1px currentcolor;
  }
}

.jv-sidebar__label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: opacity var(--jv-motion-base);
}

.jv-sidebar__chevron {
  flex: none;
  transition: opacity var(--jv-motion-base);
}

// Icon rail: labels fade out but stay readable by assistive tech; the pin label and chevrons too.
.is-collapsed {
  .jv-sidebar__label,
  .jv-sidebar__chevron {
    opacity: 0;
  }

  .jv-sidebar__pin-label {
    display: none;
  }

  .jv-sidebar__bar {
    justify-content: flex-start;
  }

  .jv-sidebar__pin {
    padding: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .jv-sidebar__label,
  .jv-sidebar__chevron,
  .jv-sidebar__link,
  .jv-sidebar__pin,
  .jv-sidebar__pin .ui-icon {
    transition: none;
  }
}
</style>
