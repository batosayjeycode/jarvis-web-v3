<script setup lang="ts">
// One permission checkbox. `mixed` shows the indeterminate state (a column where only some roles are ticked).
import { ref, watchEffect } from 'vue';

const props = withDefaults(defineProps<{ checked: boolean; mixed?: boolean; label: string; disabled?: boolean }>(), {
  mixed: false,
  disabled: false,
});
const emit = defineEmits<{ change: [value: boolean] }>();

const input = ref<HTMLInputElement | null>(null);
watchEffect(() => {
  if (input.value) input.value.indeterminate = props.mixed;
});
</script>

<template>
  <label class="perm-check" :class="{ 'perm-check--disabled': disabled }">
    <input
      ref="input"
      type="checkbox"
      class="perm-check__input"
      :checked="checked"
      :aria-checked="mixed ? 'mixed' : undefined"
      :disabled="disabled"
      @change="emit('change', ($event.target as HTMLInputElement).checked)"
    />
    <span class="jv-visually-hidden">{{ label }}</span>
  </label>
</template>

<style scoped lang="scss">
// The whole cell area is the hit target; the box itself is 18px.
.perm-check {
  display: inline-grid;
  place-items: center;
  min-width: 32px;
  min-height: 32px;
  border-radius: var(--jv-radius-sm);
  cursor: pointer;

  &:hover:not(.perm-check--disabled) {
    background: var(--jv-color-bg-row-hover);
  }

  &--disabled {
    cursor: not-allowed;
  }
}

.perm-check__input {
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: var(--jv-color-action-primary);
  cursor: inherit;
}
</style>
