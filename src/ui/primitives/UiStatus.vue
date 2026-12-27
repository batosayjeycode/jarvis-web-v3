<script setup lang="ts">
// Status = icon + text + colour (never colour alone).
import { computed } from 'vue';
import type { IconName } from './icons';
import UiIcon from './UiIcon.vue';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';
const props = withDefaults(defineProps<{ tone?: StatusTone; label: string }>(), { tone: 'neutral' });

const ICON: Record<StatusTone, IconName> = {
  success: 'check-circle',
  warning: 'alert-triangle',
  danger: 'x-circle',
  info: 'info',
  neutral: 'minus',
};
const icon = computed(() => ICON[props.tone]);
</script>

<template>
  <span class="ui-status" :class="`ui-status--${tone}`">
    <UiIcon :name="icon" :size="14" />
    <span class="ui-status__label">{{ label }}</span>
  </span>
</template>

<style scoped lang="scss">
.ui-status {
  display: inline-flex;
  gap: var(--jv-space-1);
  align-items: center;
  font-size: var(--jv-font-size-sm);

  &--success {
    color: var(--jv-color-text-success);
  }

  &--warning {
    color: var(--jv-color-text-warning);
  }

  &--danger {
    color: var(--jv-color-text-danger);
  }

  &--info {
    color: var(--jv-color-text-info);
  }

  &--neutral {
    color: var(--jv-color-text-muted);
  }
}
</style>
