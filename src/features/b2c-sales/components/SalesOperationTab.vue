<script setup lang="ts">
// Sales Operation Dashboard tab (legacy sales-new.vue, `section=sales-operation-dashboard`): the filters, then
// after Search the filters used and the widgets. Nothing loads before Search, also from a link (legacy).
// Built so far: Sales Summary. The other widgets come in later slices (see ../README.md).
import { UiEmptyState, UiResultBar, UiStaleNotice, UiTag } from '@/ui/primitives';
import { useSalesOperation } from '../composables/useSalesOperation';
import SalesSummaryCard from './SalesSummaryCard.vue';
import SodFiltersForm from './SodFiltersForm.vue';

const page = useSalesOperation();
</script>

<template>
  <div class="sod">
    <SodFiltersForm v-model="page.filters.value" :page="page" @search="page.submit" @reset="page.reset" />

    <UiEmptyState
      v-if="!page.applied.value"
      variant="first-time"
      title="Choose your filters, then press Search"
      description="Shows sales, orders and net revenue for the Main Period, compared with the Compare Period."
    />
    <template v-else>
      <section class="sod__used" aria-label="Filters used">
        <h2 class="sod__used-title">Filters used</h2>
        <ul class="sod__chips">
          <li v-for="f in page.filtersUsed.value" :key="f.key">
            <UiTag :label="`${f.label}: ${f.value}`" />
          </li>
        </ul>
      </section>
      <UiResultBar :updated-at="page.updatedAt.value" :stale="page.filtersChanged.value" />
      <UiStaleNotice v-if="page.filtersChanged.value" />
      <SalesSummaryCard :page="page" />
    </template>
  </div>
</template>

<style scoped lang="scss">
.sod {
  display: grid;
  gap: var(--jv-space-4);
  min-width: 0;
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
