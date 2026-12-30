<script setup lang="ts">
// A Sales tab not rebuilt in v3 yet: opens it in the current Jarvis with the same `section`, rather than
// showing a partial copy.
import { computed } from 'vue';
import { getConfig } from '@/platform/config';
import { UiEmptyState } from '@/ui/primitives';

const props = defineProps<{ label: string; section: string }>();
const href = computed(
  () => `${getConfig().VITE_LEGACY_APP_URL}/b2c-sociolla/sales-new?section=${encodeURIComponent(props.section)}`,
);
</script>

<template>
  <UiEmptyState
    variant="first-time"
    :title="`${label} is still in the current Jarvis`"
    description="This tab has not been rebuilt yet. It opens in the current Jarvis, with the same access."
  >
    <template #action>
      <a :href="href" class="jv-button jv-button--primary">Open {{ label }}</a>
    </template>
  </UiEmptyState>
</template>
