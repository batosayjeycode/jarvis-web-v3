<script setup lang="ts">
// Label + control + hint + error. The control inside (UiInput, UiTextarea, …) picks up the id and
// aria-describedby / aria-invalid from here.
import { computed } from 'vue';
import { provideFormField } from './form-field';
import { useUiId } from './composables/useId';

const props = withDefaults(
  defineProps<{ label: string; hint?: string; error?: string | null; required?: boolean; hideLabel?: boolean }>(),
  { error: null, required: false, hideLabel: false },
);

const id = useUiId('field');
const hintId = `${id}-hint`;
const errorId = `${id}-error`;
const describedBy = computed(
  () => [props.hint ? hintId : null, props.error ? errorId : null].filter(Boolean).join(' ') || undefined,
);
provideFormField({
  id,
  describedBy,
  invalid: computed(() => !!props.error),
  required: computed(() => props.required),
  labelled: true,
});
</script>

<template>
  <div class="jv-field">
    <label :for="id" class="jv-field__label" :class="{ 'jv-visually-hidden': hideLabel }">
      {{ label }}<span v-if="required" class="ui-field__required" aria-hidden="true"> *</span>
    </label>
    <slot />
    <p v-if="hint" :id="hintId" class="ui-field__hint">{{ hint }}</p>
    <p v-if="error" :id="errorId" class="jv-field__error">{{ error }}</p>
  </div>
</template>

<style scoped lang="scss">
.ui-field__required {
  color: var(--jv-color-text-danger);
}

.ui-field__hint,
.jv-field__error {
  margin: 0;
  font-size: var(--jv-font-size-sm);
}

.ui-field__hint {
  color: var(--jv-color-text-muted);
}
</style>
