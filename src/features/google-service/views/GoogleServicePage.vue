<script setup lang="ts">
// Google Service (legacy /google-service, digital-marketing/google-services.vue): four GA4 report tabs, each
// shown only with its permission. The tab is legacy's `section` in the URL. Each tab mounts only while open
// and starts in its default state. See ../README.md.
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { UiCard, UiIcon, UiPageHeader, UiTabs, type TabItem } from '@/ui/primitives';
import AudienceOverviewTab from '../components/AudienceOverviewTab.vue';
import DataGeneratorTab from '../components/DataGeneratorTab.vue';
import EcommerceOverviewTab from '../components/EcommerceOverviewTab.vue';
import UserTrafficTab from '../components/UserTrafficTab.vue';
import { activeTab, permittedTabs, type GaTabKey } from '../model/tabs';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const can = (roleKey: string, action: string): boolean => hasAccess(session.state.session, roleKey, action);

const tabs = computed(() => permittedTabs(can));
const tab = computed(() => activeTab(tabs.value, route.query.section));
const items = computed<TabItem[]>(() => tabs.value.map((t) => ({ value: t.key, label: t.label })));
const canConfigure = computed(() => can('general-config.user-roles', 'read'));
const configLink = computed(() =>
  tab.value ? `/general-config/user-role-permission-menu?menu_name=${tab.value.menuName}` : '',
);

const DESCRIPTIONS: Readonly<Record<GaTabKey, string>> = {
  'data-generator': 'Build a Google Analytics report from the dimensions and metrics you pick.',
  'audience-overview': 'Visitors, page views and the pages, browsers and devices they use.',
  'ecommerce-overview': 'How internal promotions are viewed, clicked and bought.',
  'influencer-performance': 'Users, orders and order value per traffic source and campaign.',
};

const active = computed({
  get: () => tab.value?.key ?? '',
  set: (key: string) => {
    const next = tabs.value.find((t) => t.key === key);
    if (!next || next.key === tab.value?.key) return;
    // Each tab opens in its default state (legacy onChangeTab pushes only the section).
    const code = route.query.country_code;
    void router.push({
      path: route.path,
      query: {
        ...(typeof code === 'string' && code ? { country_code: code } : {}),
        ...(next.section ? { section: next.section } : {}),
      },
    });
  },
});
</script>

<template>
  <div class="google-service jv-page">
    <UiPageHeader title="Google Service" v-bind="tab ? { description: DESCRIPTIONS[tab.key] } : {}">
      <template v-if="canConfigure && tab" #actions>
        <RouterLink :to="configLink" class="jv-button">
          <UiIcon name="cogs" :size="16" />
          Config Permission
        </RouterLink>
      </template>
    </UiPageHeader>

    <p v-if="!tab" class="google-service__none">You don't have access to any Google Service tab.</p>
    <UiCard v-else>
      <UiTabs v-model="active" :tabs="items" label="Google Service reports">
        <template #data-generator><DataGeneratorTab /></template>
        <template #audience-overview><AudienceOverviewTab /></template>
        <template #ecommerce-overview><EcommerceOverviewTab /></template>
        <template #influencer-performance><UserTrafficTab /></template>
      </UiTabs>
    </UiCard>
  </div>
</template>

<style scoped lang="scss">
.google-service__none {
  color: var(--jv-color-text-muted);
}
</style>
