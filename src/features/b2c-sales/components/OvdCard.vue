<script setup lang="ts">
// Order Value Distribution (legacy `aov_distribution`): orders per value range, split by Main Period, Platform
// or Store (Main Period after each response, as legacy). The cog opens the range matrix (ovd-matrix read).
import { computed, ref, watch } from 'vue';
import { formatPrice } from '@/platform/format/number';
import { UiIconButton } from '@/ui/primitives';
import type { SalesOperation } from '../composables/useSalesOperation';
import { useOvdMatrix } from '../composables/useOvdMatrix';
import { ovdChart } from '../model/ovd';
import { SPLIT_OPTIONS, splitsWithData, type SplitBy } from '../model/period';
import OvdMatrixDialog from './OvdMatrixDialog.vue';
import SodChartCard from './SodChartCard.vue';

const props = defineProps<{ page: SalesOperation }>();
const q = props.page.ovd;
const matrix = useOvdMatrix(props.page);

const split = ref<SplitBy>('main_period');
watch(
  () => q.data.value,
  () => {
    split.value = 'main_period';
  },
);
const splitOptions = computed(() => {
  const data = q.data.value;
  if (!data) return [];
  const has = splitsWithData(data);
  return SPLIT_OPTIONS.filter((o) => has.includes(o.value));
});
const spec = computed(() => {
  const data = q.data.value;
  const f = q.applied.value?.filters;
  return data && f ? ovdChart(data, split.value, f.periodType) : null;
});
const format = (v: number): string => formatPrice(v);
</script>

<template>
  <SodChartCard
    v-model:split="split"
    title="Order Value Distribution (OVD)"
    :loading="q.isLoading.value"
    :error="q.error.value"
    :spec="spec"
    :format="format"
    :split-options="splitOptions"
    @retry="q.retry"
  >
    <template v-if="matrix.canRead.value" #tools>
      <UiIconButton icon="cogs" label="Order Value Distribution Matrix" size="sm" @click="matrix.open.value = true" />
    </template>
  </SodChartCard>
  <OvdMatrixDialog v-if="matrix.canRead.value" :matrix="matrix" />
</template>
