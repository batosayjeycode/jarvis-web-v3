<script setup lang="ts">
// Toast live region: errors are role=alert, successes role=status. Top-centre like legacy; v3 draws them as light
// cards (status icon in a tinted halo, dark text) that slide in and fade out.
import type { Toast } from './toast';
import UiIcon from './UiIcon.vue';

defineProps<{ toasts: readonly Readonly<Toast>[] }>();
const emit = defineEmits<{ dismiss: [id: number] }>();
</script>

<template>
  <TransitionGroup tag="div" name="ui-toast" class="ui-toasts jv-no-print">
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
  </TransitionGroup>
</template>

<style scoped lang="scss">
.ui-toasts {
  position: fixed;
  // Spans the viewport with a margin on each side; the cards centre inside it (no shrink-to-fit + translate, which
  // mobile browsers resolve differently).
  inset: var(--jv-space-4) var(--jv-space-4) auto;
  z-index: var(--jv-z-toast);
  display: grid;
  grid-template-columns: minmax(0, 1fr); // the column never grows past the viewport, whatever the message
  gap: var(--jv-space-2);
  justify-items: center;
  pointer-events: none; // only the cards take clicks, not the gaps around them
}

.ui-toasts__item {
  --ui-toast-tone: var(--jv-color-status-success);

  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
  min-width: 300px;
  max-width: min(100%, 520px);
  padding: 10px 8px 10px 12px;
  border: 1px solid var(--jv-color-border);
  border-radius: 14px;
  background: var(--jv-color-bg-surface);
  box-shadow:
    0 1px 2px color-mix(in srgb, var(--jv-color-text-strong) 6%, transparent),
    0 12px 32px -12px color-mix(in srgb, var(--jv-color-text-strong) 28%, transparent);
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-sm);
  font-weight: 500;
  line-height: 1.4;
  white-space: pre-line;
  pointer-events: auto;

  &--error {
    --ui-toast-tone: var(--jv-color-status-danger);
  }

  // Phones: every toast takes the full width between the margins, so they line up edge to edge.
  @media (width < 576px) {
    justify-self: stretch;
    min-width: 0;
    max-width: none;
  }
}

.ui-toasts__message {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere; // long e-mail addresses or URLs wrap instead of widening the toast
}

// Solid status disc (dark tick on green, white mark on red) inside a soft halo of the same tone.
.ui-toasts__mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--ui-toast-tone);
  box-shadow: 0 0 0 5px color-mix(in srgb, var(--ui-toast-tone) 18%, transparent);
  color: var(--jv-color-on-fill-dark);
  margin-inline: 4px 2px;

  .ui-toasts__item--error & {
    color: var(--jv-color-text-inverse);
  }
}

.ui-toasts__close {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--jv-color-text-muted);
  cursor: pointer;
  transition:
    background-color var(--jv-motion-fast),
    color var(--jv-motion-fast);

  &:hover {
    background: var(--jv-color-bg-subtle);
    color: var(--jv-color-text-strong);
  }

  &:focus-visible {
    outline: 2px solid var(--jv-color-focus-ring);
    outline-offset: 1px;
  }
}

// Enter: drop in from above; leave: fade and shrink.
.ui-toast-enter-active {
  transition:
    opacity 220ms ease,
    transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.ui-toast-leave-active {
  transition:
    opacity 180ms ease,
    transform 180ms ease;
}

.ui-toast-enter-from {
  opacity: 0;
  transform: translateY(-12px) scale(0.98);
}

.ui-toast-leave-to {
  opacity: 0;
  transform: scale(0.96);
}

@media (prefers-reduced-motion: reduce) {
  .ui-toast-enter-active,
  .ui-toast-leave-active {
    transition: none;
  }
}

@media (forced-colors: active) {
  .ui-toasts__item {
    border-color: CanvasText;
  }
}
</style>
