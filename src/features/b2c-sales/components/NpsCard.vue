<script setup lang="ts">
// Net Promotor Score (legacy chart-sales.vue `NPS`): one line per store, NPS per period, offline stores only.
// A chart colours 8 lines at most: it shows the 8 stores with the most responses; the search finds others.
import { computed, ref } from 'vue';
import { formatDecimal } from '@/platform/format/number';
import { UiInput, UiSelect } from '@/ui/primitives';
import type { SalesOperation } from '../composables/useSalesOperation';
import { PERIOD_TYPES, type PeriodType } from '../model/filters';
import { MAX_NPS_STORES, MIN_STORE_SEARCH, npsChart } from '../model/offline';
import SodChartCard from './SodChartCard.vue';

const props = defineProps<{ page: SalesOperation }>();
const q = props.page.nps;

const type = ref<PeriodType>('monthly');
const typeModel = computed<string | null>({
  get: () => type.value,
  set: (v) => {
    if (v) type.value = v as PeriodType;
  },
});
const keyword = ref('');

const chart = computed(() => {
  const data = q.data.value;
  const f = q.applied.value?.filters;
  return data && f ? npsChart(data, type.value, f.main, keyword.value) : null;
});
const note = computed(() => {
  const n = chart.value?.matching ?? 0;
  return n > MAX_NPS_STORES
    ? `Showing the ${String(MAX_NPS_STORES)} stores with the most responses, of ${String(n)}. Search a store name to see others.`
    : '';
});
const format = (v: number): string => formatDecimal(v, 2);
const notOffline = computed(() => props.page.applied.value !== null && !props.page.offlineData.value);
</script>

<template>
  <div class="nps-card">
    <SodChartCard
      title="Net Promotor Score (NPS)"
      :loading="q.isLoading.value"
      :error="q.error.value"
      :spec="chart?.spec ?? null"
      :format="format"
      v-bind="
        notOffline
          ? { emptyTitle: 'For offline stores only', emptyText: 'Choose All or an offline business unit, then Search.' }
          : {
              emptyText:
                keyword.trim().length >= MIN_STORE_SEARCH
                  ? 'No store matches the search.'
                  : 'No responses for these filters.',
            }
      "
      @retry="q.retry"
    >
      <template v-if="!notOffline && q.data.value" #tools>
        <UiInput
          v-model="keyword"
          type="search"
          size="sm"
          aria-label="NPS: search stores"
          placeholder="Store, 3+ characters"
          class="nps-card__search"
        />
        <UiSelect
          v-model="typeModel"
          :options="PERIOD_TYPES"
          size="sm"
          label="NPS: period type"
          class="nps-card__type"
        />
      </template>
    </SodChartCard>
    <p v-if="note" class="nps-card__note">{{ note }}</p>
  </div>
</template>

<style scoped lang="scss">
.nps-card {
  display: grid;
  gap: var(--jv-space-2);
  min-width: 0;
}

.nps-card__search {
  width: 200px;
}

.nps-card__type {
  min-width: 130px;
}

.nps-card__note {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}
</style>
