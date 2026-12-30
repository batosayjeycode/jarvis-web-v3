<script setup lang="ts">
// Search form (legacy: Keyword, Logged At, Tracker Source, Search, Reset; then Top and Per). It edits the page's
// filterState through v-model and never requests data: only Search does (ADR-014). Top and Per belong to the
// search too, so they sit in the same form.
import { computed } from 'vue';
import {
  UiButton,
  UiDateRangePicker,
  UiFormField,
  UiInput,
  UiMultiSelect,
  UiSelect,
  UiTagsInput,
  type DateRangeValue,
  type MultiOption,
} from '@/ui/primitives';
import { startCase } from '@/platform/format/text';
import { PERS, type SearchFilters } from '../model/filters';

const model = defineModel<SearchFilters>({ required: true });
const props = defineProps<{
  timeZone: string;
  trackerSources: readonly string[];
  trackerSourcesLoading: boolean;
  topError: string | null;
  searching: boolean;
}>();
const emit = defineEmits<{ search: []; reset: [] }>();

const patch = (change: Partial<SearchFilters>): void => {
  model.value = { ...model.value, ...change };
};

const period = computed<DateRangeValue | null>({
  get: () => ({ start: model.value.start, end: model.value.end }),
  set: (v) => {
    if (v) patch({ start: v.start, end: v.end });
  },
});
const keywords = computed<string[]>({
  get: () => model.value.keywords,
  set: (v) => {
    patch({ keywords: v });
  },
});
const sourceOptions = computed<MultiOption[]>(() =>
  [...new Set([...props.trackerSources, ...model.value.platforms])].map((s) => ({ value: s, label: startCase(s) })),
);
const platforms = computed<string[]>({
  get: () => model.value.platforms,
  set: (v) => {
    patch({ platforms: v });
  },
});
const topN = computed<string>({
  get: () => model.value.topN,
  set: (v) => {
    patch({ topN: v });
  },
});
const per = computed<string | null>({
  get: () => model.value.per,
  set: (v) => {
    if (v === 'daily' || v === 'monthly' || v === 'yearly') patch({ per: v });
  },
});
</script>

<template>
  <form class="search-filters" novalidate @submit.prevent="emit('search')">
    <div class="search-filters__grid">
      <UiFormField label="Keyword" hint="Press Enter after each keyword" class="search-filters__keywords">
        <UiTagsInput v-model="keywords" label="Keyword" placeholder="All keywords" />
      </UiFormField>
      <UiFormField label="Logged At">
        <UiDateRangePicker v-model="period" :time-zone="timeZone" label="Logged At" />
      </UiFormField>
      <UiFormField label="Tracker Source">
        <UiMultiSelect
          v-model="platforms"
          :options="sourceOptions"
          :loading="trackerSourcesLoading"
          label="Tracker Source"
          placeholder="All sources"
        />
      </UiFormField>
      <UiFormField label="Top" :error="topError">
        <UiInput v-model="topN" type="number" min="1" :max="1000" inputmode="numeric" :invalid="!!topError" />
      </UiFormField>
      <UiFormField label="Per">
        <UiSelect v-model="per" :options="PERS" label="Per" />
      </UiFormField>
    </div>
    <div class="search-filters__actions">
      <UiButton type="submit" variant="primary" icon="search" :loading="searching">Search</UiButton>
      <UiButton type="button" icon="refresh" @click="emit('reset')">Reset</UiButton>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

// Desktop: Keyword (wide, may wrap to more lines as keywords are added), Logged At, Tracker Source, then the
// short Top and Per. Labels line up at the top; single-line controls are one control height.
.search-filters__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-3) var(--jv-space-4);
  align-items: start;

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include bp.up(desktop) {
    grid-template-columns: minmax(0, 1.6fr) minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 0.45fr) minmax(0, 0.6fr);
  }
}

.search-filters__keywords {
  @include bp.up(tablet) {
    grid-column: 1 / -1;
  }

  @include bp.up(desktop) {
    grid-column: auto;
  }
}

.search-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
  margin-top: var(--jv-space-4);
  padding-top: var(--jv-space-4);
  border-top: 1px solid var(--jv-color-border-subtle);
}
</style>
