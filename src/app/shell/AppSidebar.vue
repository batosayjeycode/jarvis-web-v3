<script setup lang="ts">
// Sidebar (legacy dashboard.vue .sidebar-dashboard): groups expand on click; leaves link to
// their route (routes not rebuilt yet open in the legacy app through LegacyRedirect).
import { reactive } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import type { MenuNode } from '@/features/navigation';
import { UiIcon } from '@/ui/primitives';

defineProps<{ items: readonly MenuNode[] }>();
const emit = defineEmits<{ navigate: [] }>();

const route = useRoute();
const open = reactive<Record<string, boolean>>({});
const isActive = (item: MenuNode): boolean => !!item.route && route.path === item.route.split('?')[0];
const toggle = (key: string): void => {
  open[key] = !open[key];
};
</script>

<template>
  <nav class="jv-sidebar" aria-label="Main">
    <ul class="jv-sidebar__list">
      <li v-for="menu in items" :key="menu.name">
        <RouterLink
          v-if="menu.route && !menu.childrens"
          :to="menu.route"
          class="jv-sidebar__link"
          :class="{ 'is-active': isActive(menu) }"
          @click="emit('navigate')"
        >
          <span>{{ menu.name }}</span>
        </RouterLink>
        <template v-else>
          <button type="button" class="jv-sidebar__link" :aria-expanded="!!open[menu.name]" @click="toggle(menu.name)">
            <span>{{ menu.name }}</span>
            <UiIcon :name="open[menu.name] ? 'chevron-down' : 'chevron-right'" />
          </button>
          <ul v-show="open[menu.name]" class="jv-sidebar__list jv-sidebar__list--nested">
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
                  <span>{{ child.name }}</span>
                </RouterLink>
                <template v-else-if="child.childrens">
                  <button
                    type="button"
                    class="jv-sidebar__link"
                    :aria-expanded="!!open[`${menu.name}/${child.name}`]"
                    @click="toggle(`${menu.name}/${child.name}`)"
                  >
                    <span>{{ child.name }}</span>
                    <UiIcon :name="open[`${menu.name}/${child.name}`] ? 'chevron-down' : 'chevron-right'" />
                  </button>
                  <ul v-show="open[`${menu.name}/${child.name}`]" class="jv-sidebar__list jv-sidebar__list--nested">
                    <template v-for="grandChild in child.childrens" :key="grandChild.name">
                      <li v-if="grandChild.show && grandChild.route">
                        <RouterLink
                          :to="grandChild.route"
                          class="jv-sidebar__link"
                          :class="{ 'is-active': isActive(grandChild) }"
                          @click="emit('navigate')"
                        >
                          <span>{{ grandChild.name }}</span>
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
  padding: var(--jv-space-3) var(--jv-space-4);
  overflow-y: auto;
  background: var(--jv-color-nav-bg);
}

.jv-sidebar__list {
  margin: 0;
  padding: 0;
  list-style: none;

  &--nested {
    margin-left: var(--jv-space-4);
  }
}

.jv-sidebar__link {
  display: flex;
  gap: var(--jv-space-4);
  align-items: center;
  width: 100%;
  min-height: 52px;
  padding: 0 var(--jv-space-4);
  border: 0;
  background: var(--jv-color-nav-bg);
  color: var(--jv-color-nav-text);
  font-size: var(--jv-font-size-base);
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: background-color var(--jv-motion-base);

  span {
    flex: 1;
  }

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
</style>
