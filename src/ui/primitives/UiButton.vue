<script setup lang="ts">
// Native <button> with the legacy variants (.button + btn-*). While `loading` it stays focusable,
// announces aria-busy and ignores clicks, so a double click cannot submit twice.
import { computed } from 'vue';
import type { IconName } from './icons';
import UiIcon from './UiIcon.vue';
import UiSpinner from './UiSpinner.vue';

export type ButtonVariant = 'default' | 'primary' | 'outline' | 'info' | 'success' | 'warning' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant;
    size?: ButtonSize;
    type?: 'button' | 'submit' | 'reset';
    loading?: boolean;
    disabled?: boolean;
    icon?: IconName;
    block?: boolean;
  }>(),
  { variant: 'default', size: 'md', type: 'button', loading: false, disabled: false, block: false },
);
const emit = defineEmits<{ click: [event: MouseEvent] }>();

const classes = computed(() => [
  'jv-button',
  props.variant !== 'default' && `jv-button--${props.variant}`,
  props.size === 'sm' && 'jv-button--sm',
  props.size === 'lg' && 'jv-button--large',
  props.block && 'jv-button--block',
]);

function onClick(event: MouseEvent): void {
  if (props.loading) {
    event.preventDefault();
    return;
  }
  emit('click', event);
}
</script>

<template>
  <button :type="type" :class="classes" :disabled="disabled" :aria-busy="loading || undefined" @click="onClick">
    <UiSpinner v-if="loading" />
    <UiIcon v-else-if="icon" :name="icon" />
    <slot />
  </button>
</template>
