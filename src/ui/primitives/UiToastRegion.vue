<script setup lang="ts">
// Toast live region: errors are role=alert, successes role=status. Top-centre like legacy.
import type { Toast } from './toast';
import UiIcon from './UiIcon.vue';

defineProps<{ toasts: readonly Readonly<Toast>[] }>();
const emit = defineEmits<{ dismiss: [id: number] }>();
</script>

<template>
  <div class="ui-toasts">
    <div
      v-for="t in toasts"
      :key="t.id"
      class="ui-toasts__item"
      :class="`ui-toasts__item--${t.kind}`"
      :role="t.kind === 'error' ? 'alert' : 'status'"
    >
      <span class="ui-toasts__mark" aria-hidden="true">
        <UiIcon :name="t.kind === 'error' ? 'alert-circle' : 'check'" :size="14" />
      </span>
      <span class="jv-visually-hidden">{{ t.kind === 'error' ? 'Error: ' : 'Success: ' }}</span>
      <span class="ui-toasts__message">{{ t.message }}</span>
      <button type="button" class="ui-toasts__close" aria-label="Dismiss" @click="emit('dismiss', t.id)">
        <UiIcon name="close" :size="14" />
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.ui-toasts {
  position: fixed;
  top: var(--jv-space-4);
  left: 50%;
  z-index: var(--jv-z-toast);
  display: grid;
  gap: var(--jv-space-2);
  transform: translateX(-50%);
}

.ui-toasts__item {
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
  min-width: 280px;
  max-width: min(90vw, 560px);
  padding: var(--jv-space-3) var(--jv-space-4);
  border-radius: var(--jv-radius-lg);
  background: var(--jv-color-toast-bg);
  box-shadow: var(--jv-shadow-sm);
  color: var(--jv-color-text-inverse);
  white-space: pre-line;
}

.ui-toasts__message {
  flex: 1;
}

.ui-toasts__mark {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--jv-color-status-success);
  color: var(--jv-color-on-fill-dark);

  .ui-toasts__item--error & {
    background: var(--jv-color-status-danger);
    color: var(--jv-color-text-inverse);
  }
}

.ui-toasts__close {
  display: grid;
  place-items: center;
  padding: var(--jv-space-1);
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
}
</style>
