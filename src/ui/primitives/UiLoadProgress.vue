<script setup lang="ts">
// Progress of a load made of several requests (chunked loading, ADR-015), with Cancel.
import { computed } from 'vue';
import UiButton from './UiButton.vue';

const props = defineProps<{ loaded: number; total: number; label?: string }>();
const emit = defineEmits<{ cancel: [] }>();

const fmt = (n: number): string => n.toLocaleString('en-US');
const percent = computed(() => (props.total > 0 ? Math.min(100, Math.round((props.loaded / props.total) * 100)) : 0));
const text = computed(() => `Loaded ${fmt(props.loaded)} of ${fmt(props.total)} records`);
</script>

<template>
  <div class="ui-load-progress">
    <div class="ui-load-progress__head">
      <span aria-hidden="true">{{ text }}</span>
      <UiButton size="sm" @click="emit('cancel')">Cancel</UiButton>
    </div>
    <div
      class="ui-load-progress__track"
      role="progressbar"
      :aria-label="label ?? 'Loading results'"
      aria-valuemin="0"
      :aria-valuemax="total"
      :aria-valuenow="loaded"
      :aria-valuetext="text"
    >
      <div class="ui-load-progress__bar" :style="{ width: `${percent}%` }"></div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.ui-load-progress {
  margin-bottom: var(--jv-space-3);
  font-size: var(--jv-font-size-sm);
}

.ui-load-progress__head {
  display: flex;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--jv-space-1);
}

.ui-load-progress__track {
  height: 6px;
  overflow: hidden;
  border-radius: var(--jv-radius-sm);
  background: var(--jv-color-bg-subtle);
  box-shadow: inset 0 0 0 1px var(--jv-color-border);
}

.ui-load-progress__bar {
  height: 100%;
  background: var(--jv-color-action-info);
  transition: width 0.2s ease-out;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}
</style>
