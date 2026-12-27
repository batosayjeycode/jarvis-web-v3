<script setup lang="ts">
// Legacy "Oops.." request-timeout modal (dashboard.vue, spec 07). Try Again emits the retry action.
import { computed } from 'vue';
import { useSessionStore } from '@/app/session';
import { UiButton, UiModal } from '@/ui/primitives';

const session = useSessionStore();
const open = computed({
  get: () => session.timeoutDialog.open,
  set: (value: boolean) => {
    session.timeoutDialog.open = value;
  },
});
</script>

<template>
  <UiModal v-model:open="open" title="Oops.." size="sm" role="alertdialog">
    <p class="jv-timeout__text">Etl Job is Running / Got Timeout Exception, Please try again</p>
    <template #footer>
      <UiButton variant="primary" size="lg" data-autofocus @click="session.requestRetry()">Try Again</UiButton>
    </template>
  </UiModal>
</template>

<style scoped lang="scss">
.jv-timeout__text {
  margin: 0;
}
</style>
