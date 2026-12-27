<script setup lang="ts">
// Catches render/setup errors from its subtree and shows UiErrorState instead; siblings keep
// working. Retry remounts the subtree and calls `onReset` (pages reset their queries there).
// A change of `resetKey` (e.g. the route path) clears the error too.
import { onErrorCaptured, ref, watch } from 'vue';
import UiErrorState from './UiErrorState.vue';

const props = withDefaults(
  defineProps<{ resetKey?: unknown; onReset?: () => void; onError?: (error: unknown) => void }>(),
  {},
);

const failed = ref(false);
const generation = ref(0);

onErrorCaptured((error) => {
  failed.value = true;
  props.onError?.(error);
  return false;
});

function retry(): void {
  props.onReset?.();
  failed.value = false;
  generation.value++;
}

watch(
  () => props.resetKey,
  () => {
    if (failed.value) retry();
  },
);
</script>

<template>
  <UiErrorState v-if="failed" @retry="retry" />
  <div v-else :key="generation" class="ui-error-boundary"><slot /></div>
</template>

<style scoped lang="scss">
.ui-error-boundary {
  display: contents;
}
</style>
