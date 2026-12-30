<script setup lang="ts">
// Net Revenue Growth and Achievement (legacy `net_revenue_growth_achievement`): the Sales Summary rows as bars.
// Read from the Sales Summary response, so it needs the same `read-sales-<value type>` access.
import { computed, ref } from 'vue';
import { formatMoney, formatPercent, parseAmount } from '@/platform/format/number';
import type { ValueFormat } from '@/ui/chart';
import type { SalesOperation } from '../composables/useSalesOperation';
import { periodText } from '../model/filter-info';
import { nrgaChart, type NrgaView } from '../model/nrga';
import { parseSummaryRow } from '../model/summary';
import SodChartCard from './SodChartCard.vue';

const props = defineProps<{ page: SalesOperation }>();
const q = props.page.summary;

const VIEWS: readonly { value: NrgaView; label: string }[] = [
  { value: 'amount', label: 'Net Revenue' },
  { value: 'percent', label: 'Growth & Ach. (%)' },
];
const view = ref<NrgaView>('amount');
const noAccess = computed(() => {
  const f = props.page.applied.value?.filters;
  return f && !props.page.canSeeSales(f.valueType)
    ? `Your role cannot see ${f.valueType} sales. Choose another Value Type, or ask an admin for access.`
    : '';
});
const meta = computed(() => q.data.value?.meta ?? null);

const spec = computed(() => {
  const data = q.data.value;
  const f = q.applied.value?.filters;
  if (!data || !f) return null;
  const rows = data.rows.map((r, i) => parseSummaryRow(r, i, meta.value));
  return nrgaChart(rows, view.value, periodText(f.main.start, f.main.end), periodText(f.compare.start, f.compare.end));
});
const format = computed<ValueFormat>(() =>
  view.value === 'percent' ? formatPercent : (v) => formatMoney(parseAmount(v, meta.value), meta.value),
);
</script>

<template>
  <SodChartCard
    v-model:view="view"
    title="Net Revenue Growth and Achievement"
    :loading="q.isLoading.value"
    :error="q.error.value"
    :spec="spec"
    :format="format"
    :views="VIEWS"
    height="360px"
    v-bind="noAccess ? { emptyTitle: 'Not available for this Value Type', emptyText: noAccess } : {}"
    @retry="q.retry"
  />
</template>
