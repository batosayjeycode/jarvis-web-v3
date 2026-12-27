<script setup lang="ts">
import { RouterLink } from 'vue-router';
</script>

<template>
  <main class="not-found">
    <h1>Page not found</h1>
    <p>The page does not exist or you do not have access to it.</p>
    <RouterLink to="/">Back to Home</RouterLink>
  </main>
</template>

<style scoped lang="scss">
.not-found {
  padding: 2rem;
}
</style>
