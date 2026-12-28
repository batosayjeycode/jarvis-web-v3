<script setup lang="ts">
// Says that the results shown are for the previous search, because the form has changed since. Warning tone,
// icon and bold lead (never colour alone); announced politely. Pair it with UiResultBar's `stale`.
import UiIcon from './UiIcon.vue';

withDefaults(
  defineProps<{
    /** The button that updates the results. */
    action?: string;
    /** What changed, as the lead: "Filters", "Years". */
    subject?: string;
  }>(),
  { action: 'Search', subject: 'Filters' },
);
</script>

<template>
  <p class="ui-stale-notice" role="status">
    <UiIcon name="alert-triangle" :size="18" />
    <span>
      <strong class="ui-stale-notice__lead">{{ subject }} changed.</strong>
      These results are for your previous search; press <strong>{{ action }}</strong> to update them.
    </span>
  </p>
</template>

<style scoped lang="scss">
.ui-stale-notice {
  display: flex;
  gap: var(--jv-space-2);
  align-items: flex-start;
  margin: 0 0 var(--jv-space-3);
  padding: var(--jv-space-2) var(--jv-space-3);
  border: 1px solid color-mix(in srgb, var(--jv-color-status-warning) 60%, var(--jv-color-bg-surface));
  border-left: 4px solid var(--jv-color-status-warning-strong);
  border-radius: var(--jv-radius-md);
  background: color-mix(in srgb, var(--jv-color-status-warning) 16%, var(--jv-color-bg-surface));
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-base);

  > :deep(svg) {
    flex: none;
    margin-top: 0.1em;
    color: var(--jv-color-text-warning);
  }
}

.ui-stale-notice__lead {
  color: var(--jv-color-text-warning);
}
</style>
