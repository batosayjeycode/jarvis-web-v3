<script setup lang="ts">
// The dimension and metric lists of a GA4 property (legacy data-generator.vue left column): the picked
// fields on top with a remove button each, a name filter, then each list under its category headings. A
// field that no longer combines with the picked ones is disabled and says why.
import { computed, ref } from 'vue';
import { UiCheckbox, UiIconButton, UiInput, UiFormField } from '@/ui/primitives';
import type { GaField, GaMetadata } from '../api/data-generator';
import { fieldMatches, groupFields } from '../model/data-generator';
import type { Incompatible } from '../composables/useDataGenerator';

type Kind = 'dimensions' | 'metrics';

const props = defineProps<{
  metadata: GaMetadata;
  dimensions: readonly string[];
  metrics: readonly string[];
  incompatible: Incompatible;
}>();
const emit = defineEmits<{ toggle: [kind: Kind, key: string, on: boolean] }>();

const text = ref('');
const LISTS: readonly { kind: Kind; title: string; active: string }[] = [
  { kind: 'dimensions', title: 'Dimensions', active: 'Dimensions - Active' },
  { kind: 'metrics', title: 'Metrics', active: 'Metrics - Active' },
];

const picked = (kind: Kind): readonly string[] => (kind === 'dimensions' ? props.dimensions : props.metrics);
const isOn = (kind: Kind, key: string): boolean => picked(kind).includes(key);
const isBlocked = (kind: Kind, field: GaField): boolean =>
  !isOn(kind, field.key) && props.incompatible[kind].has(field.key);

const nameOf = computed(() => {
  const map = new Map<string, string>();
  for (const f of [...props.metadata.dimensions, ...props.metadata.metrics]) map.set(f.key, f.name);
  return map;
});
const active = (kind: Kind): { key: string; name: string }[] =>
  picked(kind).map((key) => ({ key, name: nameOf.value.get(key) ?? key }));

const groups = computed(() => ({
  dimensions: groupFields(props.metadata.dimensions.filter((f) => fieldMatches(f, text.value))),
  metrics: groupFields(props.metadata.metrics.filter((f) => fieldMatches(f, text.value))),
}));
</script>

<template>
  <div class="ga-picker">
    <template v-for="list in LISTS" :key="`active-${list.kind}`">
      <div v-if="picked(list.kind).length" class="ga-picker__active">
        <p class="ga-picker__active-title">{{ list.active }}</p>
        <ul class="ga-picker__active-list">
          <li v-for="f in active(list.kind)" :key="f.key" class="ga-picker__active-item">
            <span>{{ f.name }}</span>
            <UiIconButton
              icon="trash"
              :label="`Remove ${f.name}`"
              size="sm"
              @click="emit('toggle', list.kind, f.key, false)"
            />
          </li>
        </ul>
      </div>
    </template>

    <UiFormField label="Find a field">
      <UiInput v-model="text" type="search" />
    </UiFormField>

    <section v-for="list in LISTS" :key="list.kind" class="ga-picker__list" :aria-labelledby="`ga-picker-${list.kind}`">
      <h2 :id="`ga-picker-${list.kind}`" class="ga-picker__title">{{ list.title }}</h2>
      <div class="ga-picker__scroll">
        <p v-if="!groups[list.kind].length" class="ga-picker__none">No {{ list.title.toLowerCase() }} match.</p>
        <div
          v-for="group in groups[list.kind]"
          :key="group.category"
          class="ga-picker__group"
          role="group"
          :aria-label="group.category"
        >
          <p class="ga-picker__category">{{ group.category }}</p>
          <div
            v-for="field in group.fields"
            :key="field.key"
            class="ga-picker__field"
            :class="{ 'is-blocked': isBlocked(list.kind, field) }"
            :title="
              isBlocked(list.kind, field)
                ? 'Not compatible with the selected dimensions & metrics in GA4'
                : field.description
            "
          >
            <UiCheckbox
              :model-value="isOn(list.kind, field.key)"
              :label="field.name"
              :disabled="isBlocked(list.kind, field)"
              @update:model-value="(on: boolean) => emit('toggle', list.kind, field.key, on)"
            />
            <span v-if="isBlocked(list.kind, field)" class="ga-picker__why">Not compatible</span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.ga-picker {
  display: grid;
  gap: var(--jv-space-4);
}

.ga-picker__active {
  padding: var(--jv-space-3);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-md);
  background: var(--jv-color-bg-subtle);
}

.ga-picker__active-title,
.ga-picker__title {
  margin: 0 0 var(--jv-space-2);
  font-size: var(--jv-font-size-sm);
  font-weight: 600;
}

.ga-picker__active-list {
  display: grid;
  gap: var(--jv-space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.ga-picker__active-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--jv-space-2);
  font-size: var(--jv-font-size-sm);
}

.ga-picker__scroll {
  max-height: 360px;
  overflow-y: auto;
  padding: var(--jv-space-2) var(--jv-space-3);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-md);
}

.ga-picker__category {
  margin: var(--jv-space-3) 0 var(--jv-space-1);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.ga-picker__group:first-child .ga-picker__category {
  margin-top: 0;
}

.ga-picker__field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--jv-space-2);
  padding: 2px 0;
}

.ga-picker__field.is-blocked {
  color: var(--jv-color-text-muted);
}

.ga-picker__why {
  flex: none;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
}

.ga-picker__none {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}
</style>
