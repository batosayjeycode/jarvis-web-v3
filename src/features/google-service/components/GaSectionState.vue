<script setup lang="ts">
// The outcome of one report section after Generate: its error with Try again, "No data", or the content.
import { UiEmptyState, UiErrorState } from '@/ui/primitives';
import type { Section } from '../composables/useEcommerceOverview';
import { detailOf, statusOf } from './ga-error';

defineProps<{ section: Section<readonly unknown[]> | undefined; empty: string }>();
const emit = defineEmits<{ retry: [] }>();
defineSlots<{ default: () => unknown }>();
</script>

<template>
  <UiErrorState
    v-if="section && !section.ok"
    :status="statusOf(section.error)"
    v-bind="detailOf(section.error)"
    @retry="emit('retry')"
  />
  <UiEmptyState
    v-else-if="!section || section.value.length === 0"
    variant="no-match"
    title="No data"
    :description="empty"
  />
  <slot v-else />
</template>
