<script setup lang="ts">
// The line above a report's results: page-specific details on the left (counts, view toggles), the time of the
// results on the right as a pill, and optional actions after it. When the form no longer matches the results
// (`stale`), the pill turns to the warning tone and says so; pair it with UiStaleNotice.
import { computed } from 'vue';
import UiIcon from './UiIcon.vue';

const props = withDefaults(defineProps<{ updatedAt: number | null; stale?: boolean }>(), { stale: false });

const time = computed(() =>
  props.updatedAt === null
    ? ''
    : new Date(props.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
);
</script>

<template>
  <div class="ui-result-bar">
    <div class="ui-result-bar__start">
      <slot />
    </div>
    <!-- jv-no-pdf: the pill's mixed colours draw black in a PDF picture; a PDF page prints the time as text. -->
    <p class="ui-result-bar__time jv-no-pdf" :class="{ 'ui-result-bar__time--stale': stale }" aria-live="polite">
      <template v-if="time">
        <UiIcon :name="stale ? 'alert-triangle' : 'check-circle'" :size="16" />
        <span>
          Results from <strong class="ui-result-bar__clock">{{ time }}</strong>
          <!-- UiStaleNotice announces the change; this repeats it for the eye only. -->
          <span v-if="stale" aria-hidden="true"> · outdated</span>
        </span>
      </template>
    </p>
    <slot name="end" />
  </div>
</template>

<style scoped lang="scss">
.ui-result-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2) var(--jv-space-3);
  align-items: center;
  min-height: 2rem;
  margin: 0 0 var(--jv-space-3);
}

.ui-result-bar__start {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  gap: var(--jv-space-2) var(--jv-space-3);
  align-items: center;
  min-width: 0;
}

.ui-result-bar__time {
  display: inline-flex;
  gap: var(--jv-space-2);
  align-items: center;
  margin: 0 0 0 auto;
  font-size: var(--jv-font-size-sm);

  // Empty (no results yet): keeps the line's height without drawing a pill.
  &:not(:empty) {
    padding: var(--jv-space-1) var(--jv-space-3);
    border: 1px solid color-mix(in srgb, var(--jv-color-status-success) 45%, var(--jv-color-bg-surface));
    border-radius: 999px;
    background: color-mix(in srgb, var(--jv-color-status-success) 10%, var(--jv-color-bg-surface));
    color: var(--jv-color-text-strong);

    > :deep(svg) {
      flex: none;
      color: var(--jv-color-text-success);
    }
  }

  &--stale:not(:empty) {
    border-color: color-mix(in srgb, var(--jv-color-status-warning) 60%, var(--jv-color-bg-surface));
    background: color-mix(in srgb, var(--jv-color-status-warning) 16%, var(--jv-color-bg-surface));

    > :deep(svg) {
      color: var(--jv-color-text-warning);
    }
  }
}

.ui-result-bar__clock {
  font-weight: var(--jv-font-weight-heading);
  font-variant-numeric: tabular-nums;
}
</style>
