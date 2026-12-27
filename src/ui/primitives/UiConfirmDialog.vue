<script setup lang="ts">
// Confirmation (alertdialog). The danger variant focuses Cancel first, so Enter cannot destroy.
import { ref } from 'vue';
import UiButton from './UiButton.vue';
import UiModal from './UiModal.vue';

const open = defineModel<boolean>('open', { required: true });
const props = withDefaults(
  defineProps<{
    title: string;
    message?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    loading?: boolean;
  }>(),
  { confirmLabel: 'Confirm', cancelLabel: 'Cancel', danger: false, loading: false },
);
const emit = defineEmits<{ confirm: []; cancel: [] }>();

const cancelButton = ref<{ $el: HTMLElement } | null>(null);
const confirmButton = ref<{ $el: HTMLElement } | null>(null);
const initialFocus = (): HTMLElement | undefined => (props.danger ? cancelButton : confirmButton).value?.$el;

function cancel(): void {
  open.value = false;
  emit('cancel');
}
</script>

<template>
  <UiModal
    v-model:open="open"
    :title="title"
    size="sm"
    role="alertdialog"
    :persistent="loading"
    hide-close
    :initial-focus="initialFocus"
    @close="emit('cancel')"
  >
    <p v-if="message" class="ui-confirm__message">{{ message }}</p>
    <slot />
    <template #footer>
      <UiButton ref="cancelButton" :disabled="loading" @click="cancel">{{ cancelLabel }}</UiButton>
      <UiButton
        ref="confirmButton"
        :variant="danger ? 'danger' : 'primary'"
        :loading="loading"
        @click="emit('confirm')"
      >
        {{ confirmLabel }}
      </UiButton>
    </template>
  </UiModal>
</template>

<style scoped lang="scss">
.ui-confirm__message {
  margin: 0;
}
</style>
