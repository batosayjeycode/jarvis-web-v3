<script setup lang="ts">
// Checkbox with its label. A native input, so keyboard, forms and screen readers work unchanged;
// the whole label is the click target (at least 24px tall, WCAG 2.5.8).
const model = defineModel<boolean>({ default: false });
withDefaults(defineProps<{ label: string; disabled?: boolean }>(), { disabled: false });
</script>

<template>
  <label class="ui-checkbox" :class="{ 'ui-checkbox--disabled': disabled }">
    <input v-model="model" type="checkbox" class="ui-checkbox__input" :disabled="disabled" />
    <span class="ui-checkbox__label">{{ label }}</span>
  </label>
</template>

<style scoped lang="scss">
.ui-checkbox {
  display: inline-flex;
  gap: var(--jv-space-2);
  align-items: center;
  min-height: 24px;
  color: var(--jv-color-text-strong);
  cursor: pointer;
}

.ui-checkbox__input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--jv-color-action-primary);
  cursor: inherit;

  &:focus-visible {
    outline: 2px solid var(--jv-color-focus-ring);
    outline-offset: 2px;
  }
}

.ui-checkbox--disabled {
  color: var(--jv-color-text-muted);
  cursor: not-allowed;
}
</style>
