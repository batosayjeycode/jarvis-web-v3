<script setup lang="ts">
// Search form (legacy filter-form: Keyword, Filter By, Keyword Filter, Active In). It edits the page's
// filterState through v-model and never requests data: only the Search button does (ADR-014).
import { computed } from 'vue';
import { UiButton, UiFormField, UiMultiSelect, UiSelect, UiTagsInput, type MultiOption } from '@/ui/primitives';
import { FILTER_BY_OPTIONS, type Option, type SocoFilters } from '../model/filters';
import { isTagColumn } from '../model/columns';

const model = defineModel<SocoFilters>({ required: true });
const props = defineProps<{
  activeInOptions: readonly Option[];
  searching: boolean;
  canExport: boolean;
  exporting: boolean;
  /** CSV needs a loaded result. */
  hasResults: boolean;
}>();
const emit = defineEmits<{ search: []; reset: []; export: [] }>();

const patch = (change: Partial<SocoFilters>): void => {
  model.value = { ...model.value, ...change };
};
const keywords = computed<string[]>({
  get: () => model.value.keywords,
  set: (v) => {
    patch({ keywords: v });
  },
});
const keywordFilter = computed<string[]>({
  get: () => model.value.keywordFilter,
  set: (v) => {
    patch({ keywordFilter: v });
  },
});
const filterBy = computed<string | null>({
  get: () => model.value.filterBy,
  set: (v) => {
    if (v && isTagColumn(v)) patch({ filterBy: v });
  },
});
const activeIn = computed<string[]>({
  get: () => model.value.activeIn,
  set: (v) => {
    patch({ activeIn: v });
  },
});
const channelOptions = computed<MultiOption[]>(() => props.activeInOptions.map((o) => ({ ...o })));
</script>

<template>
  <form class="soco-filters" @submit.prevent="emit('search')">
    <div class="soco-filters__grid">
      <UiFormField
        label="Keyword"
        class="soco-filters__wide"
        hint="Matches product name, EAN, reference, brand or category."
      >
        <UiTagsInput v-model="keywords" label="Keyword" placeholder="Type keyword" />
      </UiFormField>
      <UiFormField label="Filter By">
        <UiSelect v-model="filterBy" :options="FILTER_BY_OPTIONS" label="Filter By" />
      </UiFormField>
      <UiFormField label="Keyword Filter" class="soco-filters__wide">
        <UiTagsInput v-model="keywordFilter" label="Keyword Filter" placeholder="Type keyword filter" />
      </UiFormField>
      <UiFormField label="Active In">
        <UiMultiSelect v-model="activeIn" :options="channelOptions" label="Active In" placeholder="Any channel" />
      </UiFormField>
    </div>
    <div class="soco-filters__actions">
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

.soco-filters__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-3) var(--jv-space-4);
  align-items: start;

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include bp.up(desktop) {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}

.soco-filters__grid > * {
  @include bp.up(desktop) {
    grid-column: span 2;
  }
}

.soco-filters__wide {
  @include bp.up(desktop) {
    grid-column: span 4;
  }
}

.soco-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin-top: var(--jv-space-3);
}
</style>
