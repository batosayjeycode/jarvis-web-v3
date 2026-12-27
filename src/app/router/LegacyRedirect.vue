<script setup lang="ts">
// A route not rebuilt in v3 yet: hand over to the legacy app with a full-page navigation.
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { getConfig } from '@/platform/config';

const route = useRoute();
const base = getConfig().VITE_LEGACY_APP_URL;
const target = computed(() => `${base}${route.fullPath}`);

onMounted(() => {
  // Same origin without a configured base would load v3 again; show the link instead.
  if (base) window.location.replace(target.value);
});
</script>

<template>
  <main class="legacy-redirect">
    <p v-if="base">Opening this page in the current Jarvis…</p>
    <p v-else>
      This page has not been rebuilt yet.
      <a :href="target">Open it in the current Jarvis</a>.
    </p>
  </main>
</template>

<style scoped lang="scss">
.legacy-redirect {
  padding: 2rem;
}
</style>
