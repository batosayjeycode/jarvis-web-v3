<script setup lang="ts">
// Icon-only button: `label` is required by the type, and becomes the accessible name.
import UiButton, { type ButtonSize, type ButtonVariant } from './UiButton.vue';
import UiIcon from './UiIcon.vue';
import type { IconName } from './icons';

withDefaults(
  defineProps<{
    icon: IconName;
    label: string;
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
    disabled?: boolean;
    /** Set for a toggle button; leave out for an action button. */
    pressed?: boolean | null;
  }>(),
  { variant: 'ghost', size: 'md', loading: false, disabled: false, pressed: null },
);
const emit = defineEmits<{ click: [event: MouseEvent] }>();
</script>

<template>
  <UiButton
    class="ui-icon-button"
    :variant="variant"
    :size="size"
    :loading="loading"
    :disabled="disabled"
    :aria-label="label"
    :title="label"
    :aria-pressed="pressed ?? undefined"
    @click="emit('click', $event)"
  >
    <UiIcon v-if="!loading" :name="icon" />
  </UiButton>
</template>

<style scoped lang="scss">
.ui-icon-button {
  aspect-ratio: 1;
  padding: 0;
}
</style>
