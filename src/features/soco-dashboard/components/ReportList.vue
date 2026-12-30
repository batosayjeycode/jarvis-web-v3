<script setup lang="ts">
// A report's totals as label / value lines (legacy `list-formated`).
import type { ReportItem } from '../model/report';

defineProps<{ items: readonly ReportItem[] }>();
</script>

<template>
  <dl class="report-list">
    <div v-for="item in items" :key="item.label" class="report-list__row">
      <dt>{{ item.label }}</dt>
      <dd>{{ item.value }}</dd>
    </div>
  </dl>
</template>

<style scoped lang="scss">
.report-list {
  margin: 0;
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-md);
}

.report-list__row {
  display: flex;
  gap: var(--jv-space-3);
  justify-content: space-between;
  padding: var(--jv-space-2) var(--jv-space-3);
  font-size: var(--jv-font-size-sm);

  & + & {
    border-top: 1px solid var(--jv-color-border-row);
  }

  dt {
    color: var(--jv-color-text-muted);
  }

  dd {
    margin: 0;
    color: var(--jv-color-text-strong);
    font-weight: var(--jv-font-weight-heading);
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
}
</style>
