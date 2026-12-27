<script setup lang="ts">
// Menu button (APG): row actions and similar. Arrow keys, type-ahead, Escape; focus returns to the
// trigger. The default trigger is a "More actions" icon button.
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from 'reka-ui';
import type { IconName } from './icons';
import UiIcon from './UiIcon.vue';
import UiIconButton from './UiIconButton.vue';

export interface MenuAction {
  key: string;
  label: string;
  icon?: IconName;
  danger?: boolean;
  disabled?: boolean;
  /** Draw a separator above this item. */
  separated?: boolean;
}

withDefaults(defineProps<{ items: readonly MenuAction[]; label?: string; align?: 'start' | 'end' }>(), {
  label: 'More actions',
  align: 'end',
});
const emit = defineEmits<{ select: [key: string] }>();
</script>

<template>
  <DropdownMenuRoot :modal="false">
    <DropdownMenuTrigger as-child>
      <slot name="trigger"><UiIconButton icon="more" :label="label" size="sm" /></slot>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent :align="align" :side-offset="4" class="jv-menu ui-dropdown">
        <template v-for="item in items" :key="item.key">
          <DropdownMenuSeparator v-if="item.separated" class="ui-dropdown__separator" />
          <DropdownMenuItem
            class="jv-menu__item ui-dropdown__item"
            :class="{ 'ui-dropdown__item--danger': item.danger }"
            :disabled="item.disabled ?? false"
            @select="emit('select', item.key)"
          >
            <UiIcon v-if="item.icon" :name="item.icon" />
            <span>{{ item.label }}</span>
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style lang="scss">
.ui-dropdown {
  position: static;
  min-width: 180px;
}

.ui-dropdown__item {
  outline: 0;

  &[data-highlighted] {
    background: var(--jv-color-bg-row-hover);
  }

  &[data-disabled] {
    color: var(--jv-color-text-disabled);
    cursor: not-allowed;
  }

  &--danger {
    color: var(--jv-color-text-danger);
  }
}

.ui-dropdown__separator {
  height: 1px;
  margin: var(--jv-space-1) 0;
  background: var(--jv-color-border-subtle);
}
</style>
