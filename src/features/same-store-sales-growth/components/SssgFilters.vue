<script setup lang="ts">
// The Search form: year range (legacy filter-form "Year Range"). It edits the page's filterState through
// v-model and never requests data: only the Search button does (ADR-014).
import { computed } from 'vue';
import { UiButton, UiFormField, UiInput } from '@/ui/primitives';
import type { FilterErrors, SssgFilters } from '../model/filters';

const model = defineModel<SssgFilters>({ required: true });
defineProps<{ errors: FilterErrors; searching: boolean }>();
const emit = defineEmits<{ search: []; reset: [] }>();

// Digits only, at most four (legacy `onlyNumber` + maxlength).
const digits = (v: string): string => v.replace(/\D/g, '').slice(0, 4);
const startYear = computed<string>({
  get: () => model.value.startYear,
  set: (v) => {
    model.value = { ...model.value, startYear: digits(v) };
  },
});
const endYear = computed<string>({
  get: () => model.value.endYear,
  set: (v) => {
    model.value = { ...model.value, endYear: digits(v) };
  },
});
</script>

<template>
  <form class="sssg-filters" novalidate @submit.prevent="emit('search')">
    <fieldset class="sssg-filters__years">
      <legend class="sssg-filters__legend">Year Range</legend>
      <UiFormField label="Start year" :error="errors.startYear ?? null" required>
        <UiInput
          v-model="startYear"
          inputmode="numeric"
          maxlength="4"
          autocomplete="off"
          :invalid="!!errors.startYear"
        />
      </UiFormField>
      <UiFormField label="End year" :error="errors.endYear ?? null" required>
        <UiInput v-model="endYear" inputmode="numeric" maxlength="4" autocomplete="off" :invalid="!!errors.endYear" />
      </UiFormField>
    </fieldset>
    <div class="sssg-filters__actions">
      <UiButton type="submit" variant="primary" icon="search" :loading="searching">Search</UiButton>
      <UiButton type="button" variant="warning" @click="emit('reset')">Reset</UiButton>
    </div>
  </form>
</template>

<style scoped lang="scss">
.sssg-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-3) var(--jv-space-4);
  align-items: flex-end;
}

.sssg-filters__years {
  display: grid;
  grid-template-columns: repeat(2, minmax(6rem, 10rem));
  gap: var(--jv-space-3);
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.sssg-filters__legend {
  grid-column: 1 / -1;
  margin-bottom: var(--jv-space-2);
  padding: 0;
  font-weight: 600;
}

.sssg-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
}
</style>
