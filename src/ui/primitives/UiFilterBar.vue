<script setup lang="ts">
// Filter controls (default slot) above the applied filters as removable chips, with Clear all.
// Changes are announced politely: "Filters updated, N results".
import { ref, watch } from 'vue';
import UiButton from './UiButton.vue';
import UiTag from './UiTag.vue';

export interface AppliedFilter {
  key: string;
  label: string;
  value: string;
}

const props = withDefaults(
  defineProps<{ filters: readonly AppliedFilter[]; resultCount?: number | null; label?: string }>(),
  { resultCount: null, label: 'Filters' },
);
const emit = defineEmits<{ remove: [key: string]; 'clear-all': [] }>();

const announcement = ref('');
watch(
  () => [props.filters.map((f) => `${f.key}=${f.value}`).join('|'), props.resultCount] as const,
  ([, count]) => {
    announcement.value = count === null ? 'Filters updated' : `Filters updated, ${count} results`;
  },
);
</script>

<template>
  <section class="ui-filter-bar" :aria-label="label">
    <div class="ui-filter-bar__controls"><slot /></div>
    <div v-if="filters.length" class="ui-filter-bar__applied">
      <ul class="ui-filter-bar__chips" aria-label="Applied filters">
        <li v-for="f in filters" :key="f.key">
          <UiTag
            :label="`${f.label}: ${f.value}`"
            removable
            :remove-label="`Remove filter ${f.label}: ${f.value}`"
            @remove="emit('remove', f.key)"
          />
        </li>
      </ul>
      <UiButton variant="ghost" size="sm" @click="emit('clear-all')">Clear all</UiButton>
    </div>
    <p class="jv-visually-hidden" aria-live="polite">{{ announcement }}</p>
  </section>
</template>

<style scoped lang="scss">
.ui-filter-bar {
  display: grid;
  gap: var(--jv-space-3);
}

.ui-filter-bar__controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-3);
  align-items: flex-end;
}

.ui-filter-bar__applied {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
}

.ui-filter-bar__chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
