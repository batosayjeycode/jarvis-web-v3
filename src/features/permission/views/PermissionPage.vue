<script setup lang="ts">
// General Config > Permission (legacy general-config/permission.vue, route GcPermission): users, roles, user
// logs and the password policy, one tab each, shown only with read access. The tab is legacy's `section` in
// the URL; each tab mounts only while open, so it loads nothing until its Search. See ../README.md.
import { computed } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { UiCard, UiIcon, UiPageHeader, UiTabs, type TabItem } from '@/ui/primitives';
import LegacyTab from '../components/LegacyTab.vue';
import LogsTab from '../components/LogsTab.vue';
import RolesTab from '../components/RolesTab.vue';
import UsersTab from '../components/UsersTab.vue';
import { activeTab, configPermissionLink, permittedTabs, type PermissionTabKey } from '../model/tabs';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const can = (roleKey: string, action: string): boolean => hasAccess(session.state.session, roleKey, action);

const tabs = computed(() => permittedTabs(can));
const tab = computed(() => activeTab(tabs.value, route.query.section));
const items = computed<TabItem[]>(() => tabs.value.map((t) => ({ value: t.key, label: t.label })));
// Legacy: Config Permission needs user-roles read; Add New needs user-roles write (User and User Role only).
const canConfigure = computed(() => can('general-config.user-roles', 'read'));
const canAdd = computed(() => can('general-config.user-roles', 'write') && !!tab.value?.addNew);

const DESCRIPTIONS: Record<PermissionTabKey, string> = {
  user: 'Who can sign in to Jarvis, and with which role.',
  'user-role': 'The roles users are given, and what each role can do.',
  'user-logs': 'Pages users opened and files they downloaded.',
  'password-policy-config': 'Rules for passwords and how long they last.',
};

const active = computed({
  get: () => tab.value?.key ?? '',
  set: (key: string) => {
    const next = tabs.value.find((t) => t.key === key);
    if (!next || next.key === tab.value?.key) return;
    // Each tab opens in its initial state (legacy onChangeTab pushes only the section).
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
  <div class="permission-page jv-page">
    <UiPageHeader title="Permission" v-bind="tab ? { description: DESCRIPTIONS[tab.key] } : {}">
      <template v-if="tab && (canConfigure || canAdd)" #actions>
        <RouterLink v-if="canConfigure" :to="configPermissionLink(tab)" class="jv-button">
          <UiIcon name="cogs" :size="16" />
          Config Permission
        </RouterLink>
        <RouterLink v-if="canAdd && tab.addNew" :to="tab.addNew" class="jv-button jv-button--primary">
          <UiIcon name="plus" :size="16" />
          Add New
        </RouterLink>
      </template>
    </UiPageHeader>

    <p v-if="!tab" class="permission-page__none">You don't have access to any Permission tab.</p>
    <UiCard v-else>
      <UiTabs v-model="active" :tabs="items" label="Permission sections">
        <template #user><UsersTab /></template>
        <template #user-role><RolesTab /></template>
        <template #user-logs><LogsTab /></template>
        <template #password-policy-config>
          <LegacyTab label="Password Policy Config" section="password-policy-config" />
        </template>
      </UiTabs>
    </UiCard>
  </div>
</template>

<style scoped lang="scss">
.permission-page__none {
  color: var(--jv-color-text-muted);
}
</style>
