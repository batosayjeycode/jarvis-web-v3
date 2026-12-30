<script setup lang="ts">
// A tab's filter form (legacy: a search box above each column). The main fields show; the rest fold under
// "More filters" (open when one of them is set). Only Search applies the values.
import { computed, ref } from 'vue';
import { UiButton } from '@/ui/primitives';
import { urlKeysOf, type FilterField, type FilterValues } from '../model/filters';
import FilterFieldInput from './FilterFieldInput.vue';

const model = defineModel<FilterValues>({ required: true });
const props = defineProps<{
  fields: readonly FilterField[];
  /** Keys of the fields always shown. */
  primary: readonly string[];
  searching: boolean;
  canExport: boolean;
  hasResults: boolean;
  /** Prefix for element ids. */
  idPrefix: string;
  /** The country's zone (date-and-time presets). */
  timeZone: string;
}>();
const emit = defineEmits<{ search: []; reset: []; export: [] }>();

const main = computed(() => props.fields.filter((f) => props.primary.includes(f.key)));
const more = computed(() => props.fields.filter((f) => !props.primary.includes(f.key)));
const moreActive = computed(
  () => more.value.flatMap(urlKeysOf).filter((k) => (model.value[k] ?? '').trim() !== '').length,
);
const showMore = ref(moreActive.value > 0);
const moreId = computed(() => `${props.idPrefix}-more-filters`);
</script>

<template>
  <form class="tab-filters" novalidate @submit.prevent="emit('search')">
    <div class="tab-filters__grid">
      <FilterFieldInput v-for="field in main" :key="field.key" v-model="model" :field="field" :time-zone="timeZone" />
    </div>
    <template v-if="more.length">
      <button
        type="button"
        class="tab-filters__toggle"
        :aria-expanded="showMore"
        :aria-controls="moreId"
        @click="showMore = !showMore"
      >
        More filters
        <span v-if="moreActive" class="tab-filters__count">{{ moreActive }}</span>
        <span aria-hidden="true">{{ showMore ? '−' : '+' }}</span>
      </button>
      <div v-show="showMore" :id="moreId" class="tab-filters__grid tab-filters__grid--more">
        <FilterFieldInput v-for="field in more" :key="field.key" v-model="model" :field="field" :time-zone="timeZone" />
      </div>
    </template>

    <div class="tab-filters__actions">
      <UiButton type="submit" variant="primary" icon="search" :loading="searching">Search</UiButton>
      <UiButton type="button" icon="refresh" @click="emit('reset')">Reset</UiButton>
      <UiButton
        v-if="canExport"
        type="button"
        icon="download"
        :disabled="!hasResults || searching"
        @click="emit('export')"
      >
        CSV
      </UiButton>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.tab-filters__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: var(--jv-space-3) var(--jv-space-4);

  // A date-and-time range needs room for "01/Dec/2026 00:00 – 31/Dec/2026 23:59"; phones have one column.
  @include bp.up(tablet) {
    :deep(.filter-field--wide) {
      grid-column: span 2;
    }
  }

  &--more {
    margin-top: var(--jv-space-2);
  }
}

.tab-filters__toggle {
  display: inline-flex;
  gap: var(--jv-space-2);
  align-items: center;
  margin-top: var(--jv-space-3);
  padding: var(--jv-space-1) 0;
  border: 0;
  background: none;
  color: var(--jv-color-action-primary);
  font: inherit;
  font-weight: var(--jv-font-weight-heading);
  cursor: pointer;
}

.tab-filters__count {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--jv-color-action-primary);
  color: var(--jv-color-text-inverse);
  font-size: var(--jv-font-size-sm);
}

.tab-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin-top: var(--jv-space-4);
  padding-top: var(--jv-space-4);
  border-top: 1px solid var(--jv-color-border-subtle);
}
</style>
