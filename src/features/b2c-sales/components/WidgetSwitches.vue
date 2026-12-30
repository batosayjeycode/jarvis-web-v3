<script setup lang="ts">
// Widget switches (legacy quick-settings panel): a tile per widget, pressed when shown. A change applies at once
// and is kept in the URL (`arr_active_toggle`); a widget switched on after a Search loads then.
import { computed } from 'vue';
import { UiButton, UiPopover } from '@/ui/primitives';
import type { SalesOperation } from '../composables/useSalesOperation';
import { WIDGETS } from '../model/widgets';

const props = defineProps<{ page: SalesOperation }>();
const shown = computed(() => props.page.active.value.size);
const last = (key: string): boolean => shown.value === 1 && props.page.active.value.has(key);
</script>

<template>
  <UiPopover title="Widgets" width="420px">
    <template #trigger>
      <UiButton size="sm" icon="boxes">Widgets {{ shown }}/{{ WIDGETS.length }}</UiButton>
    </template>
    <p class="widgets__hint">Choose the widgets to show. Hidden widgets are not loaded.</p>
    <div class="widgets__grid" role="group" aria-label="Widgets" tabindex="-1">
      <button
        v-for="w in WIDGETS"
        :key="w.key"
        type="button"
        class="widgets__tile"
        :aria-pressed="page.active.value.has(w.key)"
        :disabled="last(w.key)"
        :title="last(w.key) ? 'At least one widget stays on' : undefined"
        @click="page.setActive(w.key, !page.active.value.has(w.key))"
      >
        <span class="widgets__alias">{{ w.alias }}</span>
        <span class="widgets__name">{{ w.name }}</span>
      </button>
    </div>
  </UiPopover>
</template>

<style scoped lang="scss">
.widgets__hint {
  margin: 0 0 var(--jv-space-3);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.widgets__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
  gap: var(--jv-space-2);
  // Short screens: the tiles scroll inside the panel, so it never leaves the viewport.
  max-height: min(36dvh, 460px);
  overflow-y: auto;
  padding: 2px; // room for the focus ring
}

.widgets__tile {
  display: grid;
  gap: 2px;
  align-content: start;
  min-height: 64px;
  padding: var(--jv-space-2);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-md);
  background: var(--jv-color-bg-surface);
  color: var(--jv-color-text-muted);
  font: inherit;
  text-align: left;
  cursor: pointer;

  &[aria-pressed='true'] {
    border-color: var(--jv-color-action-primary);
    background: color-mix(in srgb, var(--jv-color-action-primary) 8%, var(--jv-color-bg-surface));
    color: var(--jv-color-text-primary);
  }

  &:focus-visible {
    outline: 2px solid var(--jv-color-focus-ring);
    outline-offset: 2px;
  }

  &:disabled {
    cursor: not-allowed;
  }
}

.widgets__alias {
  font-weight: 700;
}

.widgets__name {
  font-size: var(--jv-font-size-sm);
  line-height: 1.3;
}
</style>
