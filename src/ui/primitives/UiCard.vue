<script setup lang="ts">
// Panel (legacy .panel): optional heading with an actions slot, body, optional footer.
withDefaults(defineProps<{ title?: string; headingLevel?: 2 | 3 | 4; flush?: boolean }>(), {
  headingLevel: 2,
  flush: false,
});
</script>

<template>
  <section class="jv-panel ui-card">
    <header v-if="title || $slots['actions']" class="jv-panel__heading ui-card__heading">
      <component :is="`h${headingLevel}`" v-if="title" class="ui-card__title">{{ title }}</component>
      <div v-if="$slots['actions']" class="ui-card__actions"><slot name="actions" /></div>
    </header>
    <div :class="flush ? 'ui-card__body--flush' : 'jv-panel__body'">
      <slot />
    </div>
    <footer v-if="$slots['footer']" class="jv-panel__footer"><slot name="footer" /></footer>
  </section>
</template>

<style scoped lang="scss">
.ui-card__heading {
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
}

.ui-card__title {
  flex: 1;
  margin: 0;
  color: var(--jv-color-text-control);
  font-size: var(--jv-font-size-base);
  font-weight: 600;
  line-height: var(--jv-line-height-base);
}

.ui-card__actions {
  display: flex;
  gap: var(--jv-space-2);
}
</style>
