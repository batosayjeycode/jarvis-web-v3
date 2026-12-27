<script setup lang="ts">
// Failed load: copy by status (401/403/404/offline/other) and Retry where it can help.
import { computed } from 'vue';
import { errorCopy } from './error-copy';
import UiButton from './UiButton.vue';
import UiIcon from './UiIcon.vue';

const props = withDefaults(defineProps<{ status?: number | null; title?: string; description?: string }>(), {
  status: null,
});
const emit = defineEmits<{ retry: [] }>();
const copy = computed(() => errorCopy(props.status));
</script>

<template>
  <div class="jv-state" role="alert">
    <UiIcon name="alert-circle" :size="32" class="ui-error__icon" />
    <p class="jv-state__title">{{ title ?? copy.title }}</p>
    <p class="ui-error__text">{{ description ?? copy.description }}</p>
    <UiButton v-if="copy.retry" icon="refresh" @click="emit('retry')">Try again</UiButton>
  </div>
</template>

<style scoped lang="scss">
.ui-error__icon {
  color: var(--jv-color-text-danger);
}

.ui-error__text {
  max-width: 48ch;
  margin: 0;
}
</style>
