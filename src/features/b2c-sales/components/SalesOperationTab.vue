<script setup lang="ts">
// Sales Operation Dashboard tab (legacy sales-new.vue, `section=sales-operation-dashboard`): the filters, then
// after Search the filters used and the widgets, in legacy order. Nothing loads before Search, also from a link
// (legacy). Widgets can be switched off (not loaded then); Export offers the PDF, Sales Summary and Top Sales.
// See ../README.md.
import { computed, ref } from 'vue';
import { ExportDialog } from '@/app/export';
import type { ExportPlan } from '@/platform/export';
import {
  UiButton,
  UiDropdownMenu,
  UiEmptyState,
  UiResultBar,
  UiStaleNotice,
  UiTag,
  type MenuAction,
} from '@/ui/primitives';
import { useSalesContribution } from '../composables/useSalesContribution';
import { useSalesOperation } from '../composables/useSalesOperation';
import { useSodExports } from '../composables/useSodExports';
import { useTopSales } from '../composables/useTopSales';
import { PERIOD_CHARTS } from '../model/period';
import { PERIOD_WIDGET } from '../model/widgets';
import ContributionCard from './ContributionCard.vue';
import FootfallCard from './FootfallCard.vue';
import NpsCard from './NpsCard.vue';
import NrgaCard from './NrgaCard.vue';
import OvdCard from './OvdCard.vue';
import PeriodChartCard from './PeriodChartCard.vue';
import SalesSummaryCard from './SalesSummaryCard.vue';
import SatisfactionCard from './SatisfactionCard.vue';
import SodFiltersForm from './SodFiltersForm.vue';
import TopSalesCard from './TopSalesCard.vue';
import WidgetSwitches from './WidgetSwitches.vue';

const page = useSalesOperation();
const contribution = useSalesContribution(page);
const top = useTopSales(page);
const exports = useSodExports(page, top);

const on = (key: string): boolean => page.active.value.has(key);
// Legacy order: the four period charts, OVD, then AUR.
const beforeOvd = computed(() => PERIOD_CHARTS.filter((c) => c.metric !== 'aur' && on(PERIOD_WIDGET[c.metric] ?? '')));
const afterOvd = computed(() => PERIOD_CHARTS.filter((c) => c.metric === 'aur' && on('aur')));
const showGrid = computed(() => beforeOvd.value.length + afterOvd.value.length > 0 || on('ovd'));

const report = ref<HTMLElement | null>(null);
const exportOpen = ref(false);
const exportPlan = ref<ExportPlan | null>(null);
const exportItems = computed<MenuAction[]>(() => [
  { key: 'pdf', label: 'PDF (web page)', icon: 'download' },
  {
    key: 'summary',
    label: 'Sales Summary (Excel)',
    icon: 'download',
    disabled: !on('sales_summary') || !exports.summaryPlan.value,
  },
  {
    key: 'top',
    label: 'Top Sales (Excel, by email)',
    icon: 'download',
    disabled: !on('top_sales') || !exports.topSalesPlan.value,
  },
]);
function onExport(key: string): void {
  if (key === 'pdf') {
    void exports.exportPdf(report.value);
    return;
  }
  exportPlan.value = key === 'summary' ? exports.summaryPlan.value : exports.topSalesPlan.value;
  if (exportPlan.value) exportOpen.value = true;
}
const jarvisLink = computed(() => (page.applied.value ? window.location.href : ''));
</script>

<template>
  <div class="sod">
    <SodFiltersForm v-model="page.filters.value" :page="page" @search="page.submit" @reset="page.reset" />

    <div class="sod__toolbar jv-no-print">
      <WidgetSwitches :page="page" />
      <UiDropdownMenu
        v-if="page.canExport.value && page.applied.value"
        :items="exportItems"
        label="Export"
        @select="onExport"
      >
        <template #trigger>
          <UiButton size="sm" icon="download" :loading="exports.exportingPdf.value">Export</UiButton>
        </template>
      </UiDropdownMenu>
    </div>

    <UiEmptyState
      v-if="!page.applied.value"
      variant="first-time"
      title="Choose your filters, then press Search"
      description="Shows sales, orders and net revenue for the Main Period, compared with the Compare Period."
    />
    <div v-else ref="report" class="sod__report" :class="{ 'jv-pdf': exports.exportingPdf.value }">
      <section class="sod__used" aria-label="Filters used">
        <h2 class="sod__used-title">Filters used</h2>
        <ul class="sod__chips">
          <li v-for="f in page.filtersUsed.value" :key="f.key">
            <UiTag :label="`${f.label}: ${f.value}`" />
          </li>
        </ul>
        <!-- Only in the PDF, so whoever reads it can open the same report in Jarvis (legacy). -->
        <p class="jv-print-only sod__link">Jarvis link: {{ jarvisLink }}</p>
      </section>
      <UiResultBar :updated-at="page.updatedAt.value" :stale="page.filtersChanged.value" />
      <UiStaleNotice v-if="page.filtersChanged.value" class="jv-no-print" />
      <SalesSummaryCard v-if="on('sales_summary')" :page="page" />
      <div v-if="showGrid" class="sod__grid">
        <PeriodChartCard v-for="c in beforeOvd" :key="c.metric" :page="page" :info="c" />
        <OvdCard v-if="on('ovd')" :page="page" />
        <PeriodChartCard v-for="c in afterOvd" :key="c.metric" :page="page" :info="c" />
      </div>
      <NrgaCard v-if="on('net_revenue_growth_achievement')" :page="page" />
      <div v-if="on('sales_contribution')" class="sod__grid">
        <ContributionCard
          v-for="(_, i) in contribution.cards.value"
          :key="i"
          :page="page"
          :contribution="contribution"
          :index="i"
        />
      </div>
      <TopSalesCard v-if="on('top_sales')" :page="page" :top="top" />
      <FootfallCard v-if="on('footfall')" :page="page" />
      <div
        v-if="on('nps') || on('customer_satisfaction')"
        class="sod__offline"
        :class="{ 'sod__offline--pair': on('nps') && on('customer_satisfaction') }"
      >
        <NpsCard v-if="on('nps')" :page="page" />
        <SatisfactionCard v-if="on('customer_satisfaction')" :page="page" />
      </div>
    </div>
    <ExportDialog v-model:open="exportOpen" :plan="exportPlan" />
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.sod {
  display: grid;
  gap: var(--jv-space-4);
  min-width: 0;
}

.sod__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--jv-space-4);

  @include bp.up(desktop) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.sod__report {
  display: grid;
  gap: var(--jv-space-4);
  min-width: 0;
}

.sod__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  justify-content: flex-end;
}

.sod__link {
  margin: 0;
  font-size: var(--jv-font-size-sm);
  word-break: break-all;
}

// Legacy: NPS takes two thirds and Customer Satisfaction one third when both show.
.sod__offline {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--jv-space-4);

  @include bp.up(desktop) {
    &--pair {
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    }
  }
}

// The PDF is drawn at the screen's width: keep the desktop columns whatever the window.
.jv-pdf .sod__grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.sod__used {
  display: grid;
  gap: var(--jv-space-2);
  padding-top: var(--jv-space-4);
  border-top: 1px solid var(--jv-color-border-subtle);
}

.sod__used-title {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
  font-weight: 600;
}

.sod__chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
