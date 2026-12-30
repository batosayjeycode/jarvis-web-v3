<script setup lang="ts">
// "Showing results for": what the shown results were searched with, as labelled chips, with the time of the
// results on the right (UiResultBar's pill, which turns to the warning tone once the form has changed). It is
// part of the PDF, so the reader knows which period and filters the numbers belong to (legacy "Filter :" line).
import { UiIcon, UiResultBar, type IconName } from '@/ui/primitives';

export interface AppliedItem {
  label: string;
  value: string;
  icon: IconName;
}

defineProps<{ items: readonly AppliedItem[]; updatedAt: number | null; stale: boolean }>();
</script>

<template>
  <div class="soco-applied" :class="{ 'soco-applied--stale': stale }">
    <UiResultBar class="soco-applied__bar" :updated-at="updatedAt" :stale="stale">
      <div class="soco-applied__body">
        <p class="soco-applied__heading">Showing results for</p>
        <dl class="soco-applied__list">
          <div v-for="item in items" :key="item.label" class="soco-applied__item">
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
.soco-applied {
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

.soco-applied__bar {
  margin: 0;
}

.soco-applied__body {
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-2);
  min-width: 0;
}

.soco-applied__heading {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
  font-weight: var(--jv-font-weight-heading);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.soco-applied__list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin: 0;
}

// One chip per filter: a quiet label, then the value in the strong ink.
.soco-applied__item {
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
