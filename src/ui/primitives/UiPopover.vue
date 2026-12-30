<script setup lang="ts">
// Non-modal panel anchored to a trigger (filters, extra detail). Focus moves in; Escape and
// outside clicks close it and focus returns to the trigger.
import { PopoverClose, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui';
import UiIcon from './UiIcon.vue';

const open = defineModel<boolean>('open', { default: false });
withDefaults(defineProps<{ title?: string; side?: 'top' | 'right' | 'bottom' | 'left'; width?: string }>(), {
  side: 'bottom',
  width: '320px',
});
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger as-child><slot name="trigger" /></PopoverTrigger>
    <PopoverPortal>
      <PopoverContent :side="side" :side-offset="6" class="ui-popover" :style="{ width }">
        <!-- A div, not <header>: portalled to <body>, a header would be a second page banner landmark. -->
        <div v-if="title" class="ui-popover__header">
          <p class="ui-popover__title">{{ title }}</p>
          <PopoverClose class="ui-popover__close" aria-label="Close"><UiIcon name="close" /></PopoverClose>
        </div>
        <slot />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style lang="scss">
.ui-popover {
  z-index: var(--jv-z-dropdown);
  max-width: calc(100vw - 2rem);
  padding: var(--jv-space-4);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-lg);
  background: var(--jv-color-bg-surface);
  box-shadow: var(--jv-shadow-popover);
  animation: jv-pop var(--jv-motion-fast) ease-out;
}

.ui-popover__header {
  display: flex;
  align-items: center;
  margin-bottom: var(--jv-space-3);
}

.ui-popover__title {
  flex: 1;
  margin: 0;
  color: var(--jv-color-text-strong);
  font-weight: 600;
}

.ui-popover__close {
  display: grid;
  place-items: center;
  padding: var(--jv-space-1);
  border: 0;
  border-radius: var(--jv-radius-sm);
  background: none;
  color: var(--jv-color-text-control);
  cursor: pointer;

  &:hover {
    background: var(--jv-color-bg-row-hover);
  }
}
</style>
