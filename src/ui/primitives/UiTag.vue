<script setup lang="ts">
// Label chip; `removable` adds a remove button named "Remove <label>".
withDefaults(defineProps<{ label: string; removable?: boolean; removeLabel?: string }>(), {
  removable: false,
});
const emit = defineEmits<{ remove: [] }>();
</script>

<template>
  <span class="ui-tag">
    <span>{{ label }}</span>
    <button
      v-if="removable"
      type="button"
      class="ui-tag__remove"
      :aria-label="removeLabel ?? `Remove ${label}`"
      @click="emit('remove')"
    >
      <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false">
        <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
      </svg>
    </button>
  </span>
</template>

<style scoped lang="scss">
.ui-tag {
  display: inline-flex;
  gap: var(--jv-space-1);
  align-items: center;
  padding: 2px var(--jv-space-2);
  border: 1px solid var(--jv-color-border-strong);
  border-radius: var(--jv-radius-sm);
  background: var(--jv-color-bg-surface);
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-sm);
}

.ui-tag__remove {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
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
</style>
