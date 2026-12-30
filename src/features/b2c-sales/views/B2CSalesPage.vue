<script setup lang="ts">
// B2C Sociolla › Sales (legacy /b2c-sociolla/sales-new, b2c-sociolla/sales-new.vue): one tab per section, each
// shown only with `read` on its key. Sales Operation Dashboard is rebuilt; the other tabs open in the current
// Jarvis. Each tab mounts only while open and starts in its default state. See ../README.md.
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { UiCard, UiIcon, UiPageHeader, UiTabs, type TabItem } from '@/ui/primitives';
import LegacyTab from '../components/LegacyTab.vue';
import SalesOperationTab from '../components/SalesOperationTab.vue';
import { activeTab, permittedTabs } from '../model/tabs';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const can = (roleKey: string, action: string): boolean => hasAccess(session.state.session, roleKey, action);

const tabs = computed(() => permittedTabs(can));
const tab = computed(() => activeTab(tabs.value, route.query.section));
const items = computed<TabItem[]>(() => tabs.value.map((t) => ({ value: t.section, label: t.label })));
const canConfigure = computed(() => can('general-config.user-roles', 'read'));
const configLink = computed(() =>
  tab.value ? `/general-config/user-role-permission-menu?menu_name=${tab.value.menuName}` : '',
);

const active = computed({
  get: () => tab.value?.section ?? '',
  set: (section: string) => {
    if (section === tab.value?.section) return;
    // Each tab opens in its default state (legacy onChangeTab pushes only the section).
    const code = route.query.country_code;
    void router.push({
      path: route.path,
      query: { ...(typeof code === 'string' && code ? { country_code: code } : {}), section },
    });
  },
});
</script>

<template>
  <div class="b2c-sales jv-page">
    <UiPageHeader title="Sales" description="Sales of the B2C business units: online, offline stores and Lilla.">
      <template v-if="canConfigure && tab" #actions>
        <RouterLink :to="configLink" class="jv-button">
          <UiIcon name="cogs" :size="16" />
          Config Permission
        </RouterLink>
      </template>
    </UiPageHeader>

    <p v-if="!tab" class="b2c-sales__none">You don't have access to any Sales tab.</p>
    <UiCard v-else>
      <UiTabs v-model="active" :tabs="items" label="Sales reports">
        <template v-for="t in tabs" :key="t.section" #[t.section]>
          <SalesOperationTab v-if="t.section === 'sales-operation-dashboard'" />
          <LegacyTab v-else :label="t.label" :section="t.section" />
        </template>
      </UiTabs>
    </UiCard>
  </div>
</template>

<style scoped lang="scss">
.b2c-sales__none {
  margin: 0;
  color: var(--jv-color-text-muted);
}
</style>
