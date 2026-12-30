<script setup lang="ts">
// Single select (APG listbox via Reka UI): type-ahead, arrow keys, Home/End, Escape. Options can
// be grouped. Inside a UiFormField the label names the trigger.
import { computed } from 'vue';
import {
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectLabel,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectViewport,
} from 'reka-ui';
import UiIcon from './UiIcon.vue';
import { useFormField } from './form-field';
import { useUiId } from './composables/useId';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  /** Options with the same group are listed together under that heading. */
  group?: string;
}

const model = defineModel<string | null>({ default: null });
const props = withDefaults(
  defineProps<{
    options: readonly SelectOption[];
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
    required?: boolean;
    size?: 'sm' | 'md';
    /** Accessible name when used outside a UiFormField. */
    label?: string;
  }>(),
  { placeholder: 'Select…', disabled: false, invalid: false, required: false, size: 'md' },
);

const field = useFormField({ id: useUiId('select'), invalid: () => props.invalid, required: () => props.required });

// Rendered here, not with Reka's SelectValue: that reads the label from mounted items, which do
// not exist while the list is closed on first render.
const selected = computed(() => props.options.find((o) => o.value === model.value));

const groups = computed(() => {
  const out: { name: string | undefined; options: SelectOption[] }[] = [];
  for (const option of props.options) {
    const last = out.at(-1);
    if (last && last.name === option.group) last.options.push(option);
    else out.push({ name: option.group, options: [option] });
  }
  return out;
});
</script>

<template>
  <SelectRoot v-model="model" :disabled="disabled" :required="field.required.value">
    <SelectTrigger
      :id="field.id"
      class="jv-input ui-select__trigger"
      :class="{ 'ui-select__trigger--sm': size === 'sm' }"
      :aria-label="field.labelled ? undefined : label"
      :aria-invalid="field.invalid.value || undefined"
      :aria-describedby="field.describedBy.value"
    >
      <span class="ui-select__value" :class="{ 'ui-select__value--placeholder': !selected }">{{
        selected?.label ?? placeholder
      }}</span>
      <UiIcon name="chevron-down" />
    </SelectTrigger>
    <SelectPortal>
      <SelectContent position="popper" :side-offset="4" class="ui-select__content">
        <SelectViewport class="ui-select__viewport">
          <template v-for="(group, gi) in groups" :key="group.name ?? `g${gi}`">
            <SelectGroup>
              <SelectLabel v-if="group.name" class="ui-select__group">{{ group.name }}</SelectLabel>
              <SelectItem
                v-for="option in group.options"
                :key="option.value"
                :value="option.value"
                :disabled="option.disabled ?? false"
                class="ui-select__item"
              >
                <SelectItemText>{{ option.label }}</SelectItemText>
                <SelectItemIndicator class="ui-select__check"><UiIcon name="check" /></SelectItemIndicator>
              </SelectItem>
            </SelectGroup>
          </template>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

<style lang="scss">
// Not scoped: the listbox is portalled to <body>.
.ui-select__trigger {
  display: flex;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: space-between;
  // Exactly one control height (padding + line height made it 37px), so it lines up with buttons and inputs.
  height: var(--jv-control-height);
  padding-block: 0;
  text-align: left;
  cursor: pointer;

  &--sm {
    height: var(--jv-control-height-sm);
  }

  &[data-disabled] {
    background: var(--jv-color-bg-muted);
    color: var(--jv-color-text-disabled);
    cursor: not-allowed;
  }
}

.ui-select__value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &--placeholder {
    color: var(--jv-color-text-muted);
  }
}

.ui-select__content {
  z-index: var(--jv-z-dropdown);
  min-width: var(--reka-select-trigger-width);
  max-height: min(320px, var(--reka-select-content-available-height));
  overflow: hidden;
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-lg);
  background: var(--jv-color-bg-surface);
  box-shadow: var(--jv-shadow-popover);
  animation: jv-pop var(--jv-motion-fast) ease-out;
}

.ui-select__viewport {
  padding: var(--jv-space-1);
}

.ui-select__group {
  padding: var(--jv-space-2) var(--jv-space-3) var(--jv-space-1);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.ui-select__item {
  position: relative;
  display: flex;
  align-items: center;
  padding: var(--jv-space-2) 32px var(--jv-space-2) var(--jv-space-3);
  border-radius: var(--jv-radius-sm);
  color: var(--jv-color-text-strong);
  cursor: pointer;
  outline: 0;
  user-select: none;

  &[data-highlighted] {
    background: var(--jv-color-bg-row-hover);
  }

  &[data-disabled] {
    color: var(--jv-color-text-disabled);
    cursor: not-allowed;
  }
}

.ui-select__check {
  position: absolute;
  right: var(--jv-space-2);
  display: inline-flex;
  color: var(--jv-color-action-primary);
}
</style>
