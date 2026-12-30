<script setup lang="ts">
// Text input. `revealable` (password) adds a Show/Hide toggle. Extra attributes (name,
// autocomplete, placeholder, …) go to the <input>.
import { computed, ref } from 'vue';
import { useFormField } from './form-field';
import { useUiId } from './composables/useId';

defineOptions({ inheritAttrs: false });

const model = defineModel<string>({ default: '' });
const props = withDefaults(
  defineProps<{
    type?: 'text' | 'email' | 'password' | 'number' | 'search' | 'url' | 'tel' | 'date' | 'datetime-local';
    revealable?: boolean;
    invalid?: boolean;
    required?: boolean;
    size?: 'sm' | 'md';
  }>(),
  { type: 'text', revealable: false, invalid: false, required: false, size: 'md' },
);

const field = useFormField({ id: useUiId('input'), invalid: () => props.invalid, required: () => props.required });
const revealed = ref(false);
// Not v-model: Vue's v-model turns a type="number" value into a number, but the model is a string.
const onInput = (event: Event): void => {
  model.value = (event.target as HTMLInputElement).value;
};
const inputType = computed(() => (props.revealable && revealed.value ? 'text' : props.type));
</script>

<template>
  <span class="ui-input" :class="{ 'ui-input--revealable': revealable }">
    <input
      v-bind="$attrs"
      :id="field.id"
      :value="model"
      class="jv-input"
      :class="{ 'ui-input__control--sm': size === 'sm' }"
      :type="inputType"
      :required="field.required.value"
      :aria-invalid="field.invalid.value || undefined"
      :aria-describedby="field.describedBy.value"
      @input="onInput"
    />
    <button
      v-if="revealable"
      type="button"
      class="jv-button jv-button--ghost jv-button--sm ui-input__reveal"
      :aria-pressed="revealed"
      :aria-controls="field.id"
      @click="revealed = !revealed"
    >
      {{ revealed ? 'Hide' : 'Show' }}<span class="jv-visually-hidden"> password</span>
    </button>
  </span>
</template>

<style scoped lang="scss">
.ui-input {
  position: relative;
  display: block;
}

.ui-input--revealable .jv-input {
  padding-right: 72px;
}

.ui-input__control--sm {
  padding-top: var(--jv-space-1);
  padding-bottom: var(--jv-space-1);
}

.ui-input__reveal {
  position: absolute;
  top: 50%;
  right: var(--jv-space-1);
  transform: translateY(-50%);
}
</style>
