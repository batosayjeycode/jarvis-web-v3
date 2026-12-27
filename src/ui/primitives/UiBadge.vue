<script setup lang="ts">
// Small count or label pill.
withDefaults(defineProps<{ tone?: 'neutral' | 'success' | 'warning' | 'danger' }>(), { tone: 'neutral' });
</script>

<template>
  <span class="jv-badge" :class="tone !== 'neutral' && `jv-badge--${tone}`"><slot /></span>
</template>
