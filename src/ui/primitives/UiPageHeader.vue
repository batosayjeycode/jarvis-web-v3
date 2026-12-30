<script setup lang="ts">
// Page header: the page's one <h1>, an optional one-line description and page-level actions (right-aligned,
// wrapping under the title on narrow screens). Used by every page so titles, spacing and actions line up.
// A white band like the page's cards, with an accent edge and the icon of the sidebar menu that holds the page
// (from the shell), so the title reads as part of the menu and of the content below it.
import UiIcon from './UiIcon.vue';
import { usePageIcon } from './page-context';

defineProps<{ title: string; description?: string }>();
const icon = usePageIcon();
</script>

<template>
  <header class="ui-page-header">
    <span v-if="icon" class="ui-page-header__icon" aria-hidden="true"><UiIcon :name="icon" :size="20" /></span>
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
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-3) var(--jv-space-4);
  align-items: center;
  overflow: hidden;
  padding: var(--jv-space-4) var(--jv-space-5) var(--jv-space-4) calc(var(--jv-space-5) + 2px);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-md);
  // A faint wash of the brand colour from the accent edge, fading to the card white.
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--jv-color-action-primary) 7%, var(--jv-color-bg-surface)) 0%,
    var(--jv-color-bg-surface) 60%
  );
  box-shadow: var(--jv-shadow-panel);

  // The accent edge: the brand colour, as on the sidebar's current item.
  &::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 4px;
    background: var(--jv-color-action-primary);
  }

  @media (max-width: 767px) {
    padding: var(--jv-space-3) var(--jv-space-4) var(--jv-space-3) calc(var(--jv-space-4) + 2px);
  }
}

.ui-page-header__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: var(--jv-radius-md);
  background: color-mix(in srgb, var(--jv-color-action-primary) 12%, var(--jv-color-bg-surface));
  color: var(--jv-color-action-primary);

  @media (max-width: 767px) {
    width: 32px;
    height: 32px;
    align-self: flex-start;
  }
}

.ui-page-header__text {
  display: grid;
  flex: 1 1 240px;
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
  margin-left: auto;

  // Phones: the actions get their own row under the title, from the left edge.
  @media (max-width: 767px) {
    flex-basis: 100%;
    margin-left: 0;
  }
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
}
</style>
