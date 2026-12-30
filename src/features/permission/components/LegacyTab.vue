<script setup lang="ts">
// A tab not rebuilt in v3 yet (User Logs, Password Policy Config): opens it in the current Jarvis, with the
// same `section`, rather than showing a partial copy.
import { computed } from 'vue';
import { getConfig } from '@/platform/config';
import { UiEmptyState } from '@/ui/primitives';

const props = defineProps<{ label: string; section: string }>();
const href = computed(() => {
  const base = getConfig().VITE_LEGACY_APP_URL;
  return `${base}/general-config/permission?section=${encodeURIComponent(props.section)}`;
});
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
