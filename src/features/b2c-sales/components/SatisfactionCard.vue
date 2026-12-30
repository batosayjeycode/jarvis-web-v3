<script setup lang="ts">
// Customer Satisfaction: responses per rating, Very Happy to Very Angry (from the NPS response), offline stores only.
import { computed } from 'vue';
import { formatPrice } from '@/platform/format/number';
import type { SalesOperation } from '../composables/useSalesOperation';
import { satisfactionChart } from '../model/offline';
import SodChartCard from './SodChartCard.vue';

const props = defineProps<{ page: SalesOperation }>();
const q = props.page.nps;
const spec = computed(() => (q.data.value ? satisfactionChart(q.data.value) : null));
const format = (v: number): string => formatPrice(v);
const notOffline = computed(() => props.page.applied.value !== null && !props.page.offlineData.value);
</script>

<template>
  <SodChartCard
    title="Customer Satisfaction"
    :loading="q.isLoading.value"
    :error="q.error.value"
    :spec="spec"
    :format="format"
    v-bind="
      notOffline
        ? { emptyTitle: 'For offline stores only', emptyText: 'Choose All or an offline business unit, then Search.' }
        : { emptyText: 'No responses for these filters.' }
    "
    @retry="q.retry"
  />
</template>
