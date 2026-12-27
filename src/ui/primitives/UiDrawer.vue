<script setup lang="ts">
// Side panel with modal behaviour (same focus/Escape/scroll rules as UiModal).
import { ref, toRef } from 'vue';
import { useOverlay } from './composables/useOverlay';
import { useUiId } from './composables/useId';
import UiIconButton from './UiIconButton.vue';

const open = defineModel<boolean>('open', { required: true });
const props = withDefaults(
  defineProps<{ title: string; side?: 'left' | 'right'; width?: string; persistent?: boolean }>(),
  { side: 'right', width: '420px', persistent: false },
);
const emit = defineEmits<{ close: [] }>();

const panel = ref<HTMLElement | null>(null);
const titleId = useUiId('drawer-title');
function close(): void {
  open.value = false;
  emit('close');
}
const { onKeydown, onBackdrop } = useOverlay(toRef(open), panel, { persistent: () => props.persistent, close });
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="ui-drawer" @mousedown.self="onBackdrop">
      <div
        ref="panel"
        class="ui-drawer__panel"
        :class="`ui-drawer__panel--${side}`"
        :style="{ width }"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        @keydown="onKeydown"
      >
        <header class="ui-drawer__header">
          <h2 :id="titleId" class="ui-drawer__title">{{ title }}</h2>
          <UiIconButton v-if="!persistent" icon="close" label="Close" size="sm" data-overlay-close @click="close" />
        </header>
        <div class="ui-drawer__body"><slot /></div>
        <footer v-if="$slots['footer']" class="ui-drawer__footer"><slot name="footer" :close="close" /></footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.ui-drawer {
  position: fixed;
  inset: 0;
  z-index: var(--jv-z-modal);
  background: var(--jv-color-bg-overlay);
}

.ui-drawer__panel {
  position: absolute;
  top: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  max-width: 100%;
  background: var(--jv-color-bg-surface);
  box-shadow: var(--jv-shadow-modal);

  &--right {
    right: 0;
  }

  &--left {
    left: 0;
  }

  &:focus {
    outline: 0;
  }
}

.ui-drawer__header,
.ui-drawer__footer {
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
  padding: var(--jv-space-4);
}

.ui-drawer__header {
  border-bottom: 1px solid var(--jv-color-border-subtle);
}

.ui-drawer__title {
  flex: 1;
  margin: 0;
  font-size: var(--jv-font-size-h5);
}

.ui-drawer__body {
  flex: 1;
  padding: var(--jv-space-4);
  overflow-y: auto;
}

.ui-drawer__footer {
  justify-content: flex-end;
  border-top: 1px solid var(--jv-color-border-subtle);
}
</style>
