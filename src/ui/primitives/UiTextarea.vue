<script setup lang="ts">
import { useFormField } from './form-field';
import { useUiId } from './composables/useId';

defineOptions({ inheritAttrs: false });

const model = defineModel<string>({ default: '' });
const props = withDefaults(defineProps<{ rows?: number; invalid?: boolean; required?: boolean }>(), {
  rows: 4,
  invalid: false,
  required: false,
});
const field = useFormField({ id: useUiId('textarea'), invalid: () => props.invalid, required: () => props.required });
</script>

<template>
  <textarea
    v-bind="$attrs"
    :id="field.id"
    v-model="model"
    class="jv-input ui-textarea"
    :rows="rows"
    :required="field.required.value"
    :aria-invalid="field.invalid.value || undefined"
    :aria-describedby="field.describedBy.value"
  ></textarea>
</template>

<style scoped lang="scss">
.ui-textarea {
  resize: vertical;
}
</style>
