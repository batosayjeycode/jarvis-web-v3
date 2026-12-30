<script setup lang="ts">
// "Showing results for": what the shown results were searched with, as labelled chips, with the time of the
// results on the right (UiResultBar's pill, which turns to the warning tone once the form has changed). Report
// pages put it above their results (and in their PDF), so the reader knows which filters the numbers belong to.
import UiIcon from './UiIcon.vue';
import UiResultBar from './UiResultBar.vue';
import type { IconName } from './icons';

export interface ResultsSummaryItem {
  label: string;
  value: string;
  icon: IconName;
}

defineProps<{ items: readonly ResultsSummaryItem[]; updatedAt: number | null; stale: boolean }>();
</script>

<template>
  <div class="ui-results-summary" :class="{ 'ui-results-summary--stale': stale }">
    <UiResultBar class="ui-results-summary__bar" :updated-at="updatedAt" :stale="stale">
      <div class="ui-results-summary__body">
        <p class="ui-results-summary__heading">Showing results for</p>
        <dl class="ui-results-summary__list">
          <div v-for="item in items" :key="item.label" class="ui-results-summary__item">
            <dt>
              <UiIcon :name="item.icon" :size="14" />
              {{ item.label }}
            </dt>
            <dd>{{ item.value }}</dd>
          </div>
        </dl>
      </div>
    </UiResultBar>
  </div>
</template>

<style scoped lang="scss">
.ui-results-summary {
  padding: var(--jv-space-3) var(--jv-space-4);
  border: 1px solid var(--jv-color-border);
  border-left: 3px solid var(--jv-color-action-primary);
  border-radius: var(--jv-radius-md);
  background: var(--jv-color-bg-surface);
  box-shadow: var(--jv-shadow-xs);

  &--stale {
    border-left-color: var(--jv-color-text-warning);
  }
}

.ui-results-summary__bar {
  margin: 0;
}

.ui-results-summary__body {
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-2);
  min-width: 0;
}

.ui-results-summary__heading {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
  font-weight: var(--jv-font-weight-heading);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.ui-results-summary__list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin: 0;
}

// One chip per filter: a quiet label, then the value in the strong ink.
.ui-results-summary__item {
  display: inline-flex;
  gap: var(--jv-space-2);
  align-items: center;
  min-width: 0;
  max-width: 100%;
  min-height: 32px;
  padding: var(--jv-space-1) var(--jv-space-3);
  border: 1px solid var(--jv-color-border-subtle);
  border-radius: var(--jv-radius-sm);
  background: var(--jv-color-bg-subtle);

  dt {
    display: inline-flex;
    flex: none;
    gap: var(--jv-space-1);
    align-items: center;
    color: var(--jv-color-text-muted);
    font-size: var(--jv-font-size-sm);
  }

  dd {
    min-width: 0;
    margin: 0;
    color: var(--jv-color-text-strong);
    font-size: var(--jv-font-size-base);
    font-weight: var(--jv-font-weight-heading);
    overflow-wrap: anywhere;
  }
}
</style>
