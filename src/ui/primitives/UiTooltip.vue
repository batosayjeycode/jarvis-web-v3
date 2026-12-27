<script setup lang="ts">
// Short text hint on hover and keyboard focus; Escape hides it. Not for essential information
// (touch users never see it): use visible text for that.
import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from 'reka-ui';

withDefaults(defineProps<{ content: string; side?: 'top' | 'right' | 'bottom' | 'left'; delay?: number }>(), {
  side: 'top',
  delay: 300,
});
</script>

<template>
  <TooltipProvider :delay-duration="delay">
    <TooltipRoot>
      <TooltipTrigger as-child><slot /></TooltipTrigger>
      <TooltipPortal>
        <TooltipContent :side="side" :side-offset="6" class="ui-tooltip">{{ content }}</TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>

<style lang="scss">
.ui-tooltip {
  z-index: var(--jv-z-toast);
  max-width: 280px;
  padding: var(--jv-space-1) var(--jv-space-2);
  border-radius: var(--jv-radius-sm);
  background: var(--jv-color-toast-bg);
  color: var(--jv-color-text-inverse);
  font-size: var(--jv-font-size-sm);
}
</style>
