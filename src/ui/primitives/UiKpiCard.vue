<script setup lang="ts">
// KPI tile. `value` arrives formatted (the page knows the currency/country). The delta reads as
// arrow + sign + colour + words, so colour is never the only signal. Loading keeps the size.
import { computed } from 'vue';
import { formatDecimal } from '@/platform/format/number';
import UiIcon from './UiIcon.vue';
import UiSkeleton from './UiSkeleton.vue';

const props = withDefaults(
  defineProps<{
    label: string;
    value: string | null;
    /** Change in percent (12.5 = +12.5 %). null/undefined hides the delta. */
    delta?: number | null;
    comparison?: string;
    /** false for metrics where a rise is bad (e.g. cancellations). */
    positiveIsGood?: boolean;
    loading?: boolean;
  }>(),
  { delta: null, comparison: 'vs previous period', positiveIsGood: true, loading: false },
);

const trend = computed(() => {
  const d = props.delta;
  if (d === null || !Number.isFinite(d)) return null;
  const direction = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
  const good = direction === 'flat' ? null : (direction === 'up') === props.positiveIsGood;
  const sign = d > 0 ? '+' : d < 0 ? '−' : '';
  return {
    direction,
    tone: good === null ? 'neutral' : good ? 'good' : 'bad',
    text: `${sign}${formatDecimal(Math.abs(d), 2)}%`,
    spoken: `${direction === 'flat' ? 'unchanged' : direction} ${formatDecimal(Math.abs(d), 2)}% ${props.comparison}`,
  };
});
</script>

<template>
  <article class="jv-box ui-kpi" :aria-busy="loading || undefined">
    <h3 class="ui-kpi__label">{{ label }}</h3>
    <template v-if="loading">
      <UiSkeleton width="60%" height="32px" />
      <UiSkeleton width="40%" height="18px" />
    </template>
    <template v-else>
      <p class="ui-kpi__value">{{ value ?? '–' }}</p>
      <p v-if="trend" class="ui-kpi__delta" :class="`ui-kpi__delta--${trend.tone}`">
        <UiIcon
          v-if="trend.direction !== 'flat'"
          :name="trend.direction === 'up' ? 'arrow-up' : 'arrow-down'"
          :size="14"
        />
        <span aria-hidden="true">{{ trend.text }} {{ comparison }}</span>
        <span class="jv-visually-hidden">{{ trend.spoken }}</span>
      </p>
      <slot name="sparkline" />
    </template>
    <div v-if="$slots['freshness']" class="ui-kpi__freshness"><slot name="freshness" /></div>
  </article>
</template>

<style scoped lang="scss">
.ui-kpi {
  display: grid;
  align-content: start;
  gap: var(--jv-space-2);
  min-height: 128px;
}

.ui-kpi__label {
  margin: 0;
  color: var(--jv-color-text-primary);
  font-size: var(--jv-font-size-sm);
  font-weight: 400;
  text-transform: uppercase;
}

.ui-kpi__value {
  margin: 0;
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-h4);
  font-variant-numeric: tabular-nums;
  line-height: 32px;
}

.ui-kpi__delta {
  display: flex;
  gap: var(--jv-space-1);
  align-items: center;
  margin: 0;
  font-size: var(--jv-font-size-sm);
  font-variant-numeric: tabular-nums;

  &--good {
    color: var(--jv-color-text-success);
  }

  &--bad {
    color: var(--jv-color-text-danger);
  }

  &--neutral {
    color: var(--jv-color-text-muted);
  }
}

.ui-kpi__freshness {
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}
</style>
