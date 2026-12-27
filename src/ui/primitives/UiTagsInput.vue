<script setup lang="ts">
// Free-text tags (legacy taggable c-multiselect, e.g. typed category names). Enter adds the typed text,
// Backspace on an empty field selects then removes the last tag, each tag has a named remove button.
// Duplicates are ignored, like legacy. Built on Reka TagsInput (ADR-004).
import { TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText, TagsInputRoot } from 'reka-ui';
import UiIcon from './UiIcon.vue';
import { useFormField } from './form-field';
import { useUiId } from './composables/useId';

const model = defineModel<string[]>({ default: () => [] });
const props = withDefaults(
  defineProps<{
    /** Accessible name outside a UiFormField. */
    label?: string;
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
  }>(),
  { label: 'Tags', placeholder: 'Type and press Enter', disabled: false, invalid: false },
);

const field = useFormField({ id: useUiId('tags'), invalid: () => props.invalid, required: () => false });

function update(value: unknown): void {
  model.value = Array.isArray(value) ? value.map((v) => String(v).trim()).filter(Boolean) : [];
}
</script>

<template>
  <TagsInputRoot
    :model-value="model"
    :disabled="disabled"
    class="jv-input ui-tags"
    :class="{ 'ui-tags--disabled': disabled }"
    @update:model-value="update"
  >
    <TagsInputItem v-for="tag in model" :key="tag" :value="tag" class="ui-tags__tag">
      <TagsInputItemText class="ui-tags__text" />
      <TagsInputItemDelete class="ui-tags__remove" :aria-label="`Remove ${tag}`">
        <UiIcon name="close" :size="12" />
      </TagsInputItemDelete>
    </TagsInputItem>
    <TagsInputInput
      :id="field.id"
      class="ui-tags__input"
      :placeholder="model.length ? '' : placeholder"
      :aria-label="field.labelled ? undefined : label"
      :aria-describedby="field.describedBy.value"
      :aria-invalid="field.invalid.value || undefined"
    />
  </TagsInputRoot>
</template>

<style scoped lang="scss">
.ui-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-1);
  align-items: center;
  min-height: 38px;
  padding: var(--jv-space-1) var(--jv-space-2);
  cursor: text;

  &:focus-within {
    border-color: var(--jv-color-focus-ring);
    box-shadow: 0 0 0 1px var(--jv-color-focus-ring);
  }

  &--disabled {
    background: var(--jv-color-bg-muted);
    cursor: not-allowed;
  }
}

.ui-tags__tag {
  display: inline-flex;
  gap: 2px;
  align-items: center;
  padding: 2px 2px 2px var(--jv-space-2);
  border-radius: var(--jv-radius-sm);
  background: var(--jv-color-bg-subtle);
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-sm);

  &[data-state='active'] {
    outline: 2px solid var(--jv-color-focus-ring);
  }
}

.ui-tags__remove {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: var(--jv-radius-sm);
  background: none;
  color: var(--jv-color-text-control);
  cursor: pointer;

  &:hover {
    background: var(--jv-color-bg-row-hover);
  }
}

.ui-tags__input {
  flex: 1;
  min-width: 120px;
  padding: 4px 0;
  border: 0;
  background: transparent;
  color: var(--jv-color-text-control);
  outline: 0;

  &::placeholder {
    color: var(--jv-color-text-muted);
  }
}
</style>
