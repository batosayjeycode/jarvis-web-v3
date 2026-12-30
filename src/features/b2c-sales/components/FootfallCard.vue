<script setup lang="ts">
// Footfall (legacy chart-sales.vue `Footfall`): store entries or OCR per store and period, offline stores only.
// Its Period Type picks the daily, monthly or yearly figures, whatever the filter's Period Type.
import { computed, ref } from 'vue';
import { formatPercent, formatPrice } from '@/platform/format/number';
import type { ValueFormat } from '@/ui/chart';
import { UiSelect } from '@/ui/primitives';
import type { SalesOperation } from '../composables/useSalesOperation';
import { periodText } from '../model/filter-info';
import { PERIOD_TYPES, type PeriodType } from '../model/filters';
import { footfallChart, type FootfallView } from '../model/offline';
import SodChartCard from './SodChartCard.vue';

const props = defineProps<{ page: SalesOperation }>();
const q = props.page.footfall;

const VIEWS: readonly { value: FootfallView; label: string }[] = [
  { value: 'footfall', label: 'Footfall' },
  { value: 'ocr', label: 'OCR (%)' },
];
const view = ref<FootfallView>('footfall');
const type = ref<PeriodType>('monthly');
const typeModel = computed<string | null>({
  get: () => type.value,
  set: (v) => {
    if (v) type.value = v as PeriodType;
  },
});

const spec = computed(() => {
  const data = q.data.value;
  const f = q.applied.value?.filters;
  return data && f ? footfallChart(data, type.value, f.main, view.value, periodText(f.main.start, f.main.end)) : null;
});
const format = computed<ValueFormat>(() => (view.value === 'ocr' ? formatPercent : (v) => formatPrice(v)));
const notOffline = computed(() => props.page.applied.value !== null && !props.page.offlineData.value);
</script>

<template>
  <SodChartCard
    v-model:view="view"
    title="Footfall"
    :loading="q.isLoading.value"
    :error="q.error.value"
    :spec="spec"
    :format="format"
    :views="VIEWS"
    v-bind="
      notOffline
        ? { emptyTitle: 'For offline stores only', emptyText: 'Choose All or an offline business unit, then Search.' }
        : { emptyText: 'No store entries for these filters. Footfall covers offline stores only.' }
    "
    @retry="q.retry"
  >
    <template v-if="!notOffline" #tools>
      <UiSelect
        v-model="typeModel"
        :options="PERIOD_TYPES"
        size="sm"
        label="Footfall: period type"
        class="offline__type"
      />
    </template>
  </SodChartCard>
</template>

<style scoped lang="scss">
.offline__type {
  min-width: 130px;
}
</style>
