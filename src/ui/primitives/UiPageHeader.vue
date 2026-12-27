<script setup lang="ts">
// Page header: the page's one <h1>, an optional one-line description and page-level actions (right-aligned,
// wrapping under the title on narrow screens). Used by every page so titles, spacing and actions line up.
defineProps<{ title: string; description?: string }>();
</script>

<template>
  <header class="ui-page-header">
    <div class="ui-page-header__text">
      <h1 class="ui-page-header__title">{{ title }}</h1>
      <p v-if="description || $slots['description']" class="ui-page-header__description">
        <slot name="description">{{ description }}</slot>
      </p>
    </div>
    <div v-if="$slots['actions']" class="ui-page-header__actions"><slot name="actions" /></div>
  </header>
</template>

<style scoped lang="scss">
.ui-page-header {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-3) var(--jv-space-4);
  align-items: flex-end;
  justify-content: space-between;
}

.ui-page-header__text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.ui-page-header__title {
  margin: 0;
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-title);
  font-weight: var(--jv-font-weight-heading);
  line-height: 1.25;
  letter-spacing: -0.02em;
}

.ui-page-header__description {
  max-width: 72ch;
  margin: 0;
  color: var(--jv-color-text-muted);
}

.ui-page-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
}
</style>
