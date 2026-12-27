<script setup lang="ts">
// Search form (legacy: Period, Keyword, Search, Reset, CSV). It edits the page's filterState through v-model
// and never requests data: only the Search button does (ADR-014).
import { computed } from 'vue';
import { UiButton, UiDateRangePicker, UiFormField, UiInput, type DateRangeValue } from '@/ui/primitives';
import type { WishlistFilters } from '../model/filters';

const model = defineModel<WishlistFilters>({ required: true });
defineProps<{
  timeZone: string;
  searching: boolean;
  canExport: boolean;
  exporting: boolean;
  /** CSV needs a loaded result. */
  hasResults: boolean;
}>();
const emit = defineEmits<{ search: []; reset: []; export: [] }>();

const period = computed<DateRangeValue | null>({
  get: () => ({ start: model.value.start, end: model.value.end }),
  set: (v) => {
    if (v) model.value = { ...model.value, start: v.start, end: v.end };
  },
});
const keyword = computed<string>({
  get: () => model.value.keyword,
  set: (v) => {
    model.value = { ...model.value, keyword: v };
  },
});
</script>

<template>
  <form class="wishlist-filters" @submit.prevent="emit('search')">
    <div class="wishlist-filters__grid">
      <UiFormField label="Period">
        <UiDateRangePicker v-model="period" :time-zone="timeZone" label="Period" />
      </UiFormField>
      <UiFormField label="Keyword">
        <UiInput v-model="keyword" type="search" />
      </UiFormField>
    </div>
    <div class="wishlist-filters__actions">
      <UiButton type="submit" variant="primary" icon="search" :loading="searching">Search</UiButton>
      <UiButton type="button" variant="warning" @click="emit('reset')">Reset</UiButton>
      <UiButton
        v-if="canExport"
        type="button"
        variant="info"
        icon="download"
        :loading="exporting"
        :disabled="!hasResults"
        @click="emit('export')"
      >
        CSV
      </UiButton>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.wishlist-filters__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-3) var(--jv-space-4);
  align-items: start;

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.wishlist-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin-top: var(--jv-space-3);
}
</style>
