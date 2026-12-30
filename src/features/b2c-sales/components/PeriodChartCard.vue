<script setup lang="ts">
// One period chart (legacy chart-sales.vue): Order Count, NMV, AUT, AOV or AUR per period, split by Main Period,
// Platform or Store. All five read the same /period response.
import { computed, ref, watch } from 'vue';
import { isOfflineBusinessUnit } from '@/platform/country/business-units';
import { formatDecimal, formatMoney, formatPercent, formatPrice, isCurrencyColumn } from '@/platform/format/number';
import type { ValueFormat } from '@/ui/chart';
import type { SalesOperation } from '../composables/useSalesOperation';
import { periodText } from '../model/filter-info';
import {
  defaultSplit,
  periodChart,
  periodList,
  SPLIT_OPTIONS,
  splitsWithData,
  type PeriodChartInfo,
  type PeriodView,
  type SplitBy,
} from '../model/period';
import SodChartCard from './SodChartCard.vue';

const props = defineProps<{ page: SalesOperation; info: PeriodChartInfo }>();
const q = props.page.period;

const VIEWS: readonly { value: PeriodView; label: string }[] = [
  { value: 'value', label: 'Value' },
  { value: 'growth', label: 'Growth (%)' },
];
const view = ref<PeriodView>('value');
const split = ref<SplitBy>('main_period');

const filters = computed(() => q.applied.value?.filters ?? null);
const available = computed(() => (q.data.value ? splitsWithData(q.data.value) : []));
const splitOptions = computed(() => SPLIT_OPTIONS.filter((o) => available.value.includes(o.value)));
// Legacy: after each response, Store for an offline business unit, else Platform (when it has rows).
watch(
  () => q.data.value,
  () => {
    const wanted = defaultSplit(isOfflineBusinessUnit(filters.value?.businessUnit));
    split.value = available.value.includes(wanted) ? wanted : 'main_period';
  },
  { immediate: true },
);

const spec = computed(() => {
  const data = q.data.value;
  const f = filters.value;
  if (!data || !f) return null;
  return periodChart({
    data,
    info: props.info,
    split: split.value,
    view: view.value,
    periods: periodList(f.main, f.compare, f.periodType),
    mainText: periodText(f.main.start, f.main.end),
    compareText: periodText(f.compare.start, f.compare.end),
  });
});

const format = computed<ValueFormat>(() => {
  if (view.value === 'growth') return formatPercent;
  const meta = q.data.value?.meta ?? null;
  if (props.info.metric === 'aut') return (v) => formatDecimal(v, 2);
  if (props.info.metric === 'order') return (v) => formatPrice(v);
  return isCurrencyColumn(meta, props.info.metric) || !meta ? (v) => formatMoney(v, meta) : (v) => formatPrice(v);
});
</script>

<template>
  <SodChartCard
    v-model:split="split"
    v-model:view="view"
    :title="info.title"
    :loading="q.isLoading.value"
    :error="q.error.value"
    :spec="spec"
    :format="format"
    :split-options="splitOptions"
    :views="VIEWS"
    @retry="q.retry"
  />
</template>
