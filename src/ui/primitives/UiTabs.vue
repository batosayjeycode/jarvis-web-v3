<script setup lang="ts">
// Tabs (APG via Reka UI): arrow keys move, Home/End, automatic activation. Panels mount only while
// active (lazy). Pass only the tabs the user may see; bind v-model to the URL with
// platform/url `useQueryParam` so a tab can be linked and refreshed.
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui';

export interface TabItem {
  value: string;
  label: string;
  disabled?: boolean;
}

const model = defineModel<string>({ required: true });
defineProps<{ tabs: readonly TabItem[]; label: string }>();
defineSlots<Record<string, () => unknown>>();
</script>

<template>
  <TabsRoot v-model="model" class="ui-tabs" unmount-on-hide>
    <TabsList class="jv-tabs" :aria-label="label">
      <TabsTrigger
        v-for="tab in tabs"
        :key="tab.value"
        :value="tab.value"
        :disabled="tab.disabled ?? false"
        class="jv-tabs__tab"
      >
        {{ tab.label }}
      </TabsTrigger>
    </TabsList>
    <TabsContent v-for="tab in tabs" :key="tab.value" :value="tab.value" class="ui-tabs__panel">
      <slot :name="tab.value" />
    </TabsContent>
  </TabsRoot>
</template>

<style scoped lang="scss">
.ui-tabs__panel {
  padding: var(--jv-space-4) 0;

  &:focus-visible {
    outline-offset: 4px;
  }
}
</style>
