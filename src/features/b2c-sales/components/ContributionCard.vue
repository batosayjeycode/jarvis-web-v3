<script setup lang="ts">
// One Sales Contribution card: an element (Split Element), Split By, Pie or Bars; Duplicate adds a copy after it.
import { computed } from 'vue';
import { formatMoney, formatPercent, formatPrice } from '@/platform/format/number';
import type { ValueFormat } from '@/ui/chart';
import { UiButton, UiIconButton, UiSelect } from '@/ui/primitives';
import type { SalesContribution } from '../composables/useSalesContribution';
import type { SalesOperation } from '../composables/useSalesOperation';
import {
  contributionChart,
  contributionPoints,
  defaultCard,
  ELEMENTS,
  elementOf,
  type ContributionCard,
} from '../model/contribution';
import { SPLIT_OPTIONS, splitsWithData, type SplitBy } from '../model/period';
import SodChartCard from './SodChartCard.vue';

const props = defineProps<{ page: SalesOperation; contribution: SalesContribution; index: number }>();
const c = props.contribution;

const VIEWS = [
  { value: 'pie', label: 'Pie' },
  { value: 'bars', label: 'Bars' },
] as const;
type View = (typeof VIEWS)[number]['value'];

const card = computed<ContributionCard>(() => c.cards.value[props.index] ?? defaultCard(false));
const element = computed(() => elementOf(card.value.element));
const state = computed(() => c.source(card.value.element));
const title = computed(() =>
  c.cards.value.length > 1 ? `Sales Contribution ${String(props.index + 1)}` : 'Sales Contribution',
);

const elementOptions = ELEMENTS.map((e) => ({ value: e.value, label: e.label }));
const elementModel = computed<string | null>({
  get: () => card.value.element,
  set: (v) => {
    if (v) c.update(props.index, { element: v });
  },
});
// A split the element has no rows for (e.g. Store for an online search) falls back to Main Period.
const effectiveSplit = computed<SplitBy>(() => {
  const data = state.value.data;
  return !data || splitsWithData(data).includes(card.value.split) ? card.value.split : 'main_period';
});
const split = computed<string>({
  get: () => effectiveSplit.value,
  set: (v) => {
    c.update(props.index, { split: v as SplitBy });
  },
});
const view = computed<View>({
  get: () => (card.value.pie ? 'pie' : 'bars'),
  set: (v) => {
    c.update(props.index, { pie: v === 'pie' });
  },
});
const splitOptions = computed(() => {
  const data = state.value.data;
  if (!data) return [];
  const has = splitsWithData(data);
  return SPLIT_OPTIONS.filter((o) => has.includes(o.value));
});

const spec = computed(() => {
  const data = state.value.data;
  const f = props.page.applied.value?.filters;
  if (!data || !f) return null;
  const points = contributionPoints(data, element.value, effectiveSplit.value, f.periodType);
  return contributionChart(points, card.value.pie, `Total ${element.value.label}`);
});
const format = computed<ValueFormat>(() => {
  const meta = state.value.data?.meta ?? null;
  if (element.value.format === 'money') return (v) => formatMoney(v, meta);
  if (element.value.format === 'percent') return formatPercent;
  return (v) => formatPrice(v);
});
</script>

<template>
  <SodChartCard
    v-model:split="split"
    v-model:view="view"
    :title="title"
    :loading="state.loading"
    :error="state.error"
    :spec="spec"
    :format="format"
    :split-options="splitOptions"
    :views="VIEWS"
    height="360px"
    @retry="state.retry"
  >
    <template #tools>
      <UiSelect
        v-model="elementModel"
        :options="elementOptions"
        size="sm"
        :label="`${title}: split element`"
        class="contribution__element"
      />
      <UiButton size="sm" icon="copy" @click="c.duplicate(index)">Duplicate</UiButton>
      <UiIconButton
        v-if="c.cards.value.length > 1"
        icon="trash"
        size="sm"
        :label="`Remove ${title}`"
        @click="c.remove(index)"
      />
    </template>
  </SodChartCard>
</template>

<style scoped lang="scss">
.contribution__element {
  min-width: 220px;
}
</style>
