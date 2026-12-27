<script setup lang="ts">
// Modal dialog (APG): Teleported to <body>, focus trapped and returned, Escape/backdrop close
// unless `persistent`, page scroll locked.
import { computed, ref, toRef } from 'vue';
import { useOverlay } from './composables/useOverlay';
import { useUiId } from './composables/useId';
import UiIconButton from './UiIconButton.vue';

const open = defineModel<boolean>('open', { required: true });
const props = withDefaults(
  defineProps<{
    title: string;
    size?: 'sm' | 'md' | 'lg';
    persistent?: boolean;
    role?: 'dialog' | 'alertdialog';
    hideClose?: boolean;
    initialFocus?: () => HTMLElement | null | undefined;
  }>(),
  { size: 'md', persistent: false, role: 'dialog', hideClose: false },
);
const emit = defineEmits<{ close: [] }>();

const panel = ref<HTMLElement | null>(null);
const titleId = useUiId('modal-title');
const width = computed(() => ({ sm: '400px', md: '560px', lg: '880px' })[props.size]);

function close(): void {
  open.value = false;
  emit('close');
}
const { onKeydown, onBackdrop } = useOverlay(toRef(open), panel, {
  persistent: () => props.persistent,
  close,
  ...(props.initialFocus ? { initialFocus: props.initialFocus } : {}),
});
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="jv-modal" @mousedown.self="onBackdrop">
      <div
        ref="panel"
        class="jv-modal__dialog ui-modal"
        :style="{ '--jv-modal-width': width }"
        :role="role"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        @keydown="onKeydown"
      >
        <header class="ui-modal__header">
          <h2 :id="titleId" class="jv-modal__title">{{ title }}</h2>
          <UiIconButton
            v-if="!hideClose && !persistent"
            icon="close"
            label="Close"
            size="sm"
            data-overlay-close
            @click="close"
          />
        </header>
        <div class="ui-modal__body"><slot /></div>
        <footer v-if="$slots['footer']" class="ui-modal__footer"><slot name="footer" :close="close" /></footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.ui-modal {
  display: grid;
  gap: var(--jv-space-4);
  max-height: calc(100vh - 96px);
  overflow: auto;

  &:focus {
    outline: 0;
  }
}

.ui-modal__header {
  display: flex;
  gap: var(--jv-space-3);
  align-items: flex-start;

  .jv-modal__title {
    flex: 1;
    margin: 0;
  }
}

.ui-modal__footer {
  display: flex;
  gap: var(--jv-space-2);
  justify-content: flex-end;
  padding-top: var(--jv-space-4);
  border-top: 1px solid var(--jv-color-border-subtle);
}
</style>
