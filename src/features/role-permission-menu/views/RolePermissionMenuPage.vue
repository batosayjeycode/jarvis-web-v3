<script setup lang="ts">
// General Config > User Role Permission Menu (legacy general-config/permission/user-role-permission-menu.vue,
// route GcUserRolePermissionMenu), opened from each report's "Config Permission" link with `menu_name`:
// which roles may use that menu, one checkbox per permission action. See ../README.md.
import { computed, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ExportDialog } from '@/app/export';
import { useSessionStore } from '@/app/session';
import {
  UiButton,
  UiCard,
  UiConfirmDialog,
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiPageHeader,
  UiPagination,
  UiStaleNotice,
  type DataColumn,
  type DataHeaderGroup,
  type DataSort,
  UiTableSearch,
} from '@/ui/primitives';
import PermissionCheck from '../components/PermissionCheck.vue';
import RoleFiltersForm from '../components/RoleFiltersForm.vue';
import { useRolePermissionMenu } from '../composables/useRolePermissionMenu';
import { columnGroups } from '../model/menu';
import { columnState, type RoleRow } from '../model/roles';

const page = useRolePermissionMenu();
const { roles, table } = page;
const router = useRouter();
const session = useSessionStore();
const MAX_PAGE_SIZE = 100;

const ALL_ID = '__all';
// Columns follow the searched menu (the form's menu is the same: another menu_name drops the results).
const permColumns = computed(() => roles.applied.value?.menu.columns ?? page.menu.value?.columns ?? []);
const columns = computed<DataColumn[]>(() => [
  { key: 'role_name', label: 'Role Name', sortable: true, sticky: true, width: 200 },
  { key: 'role_desc', label: 'Role Description', sortable: true, sticky: true, width: 240 },
  ...permColumns.value.map((c) => ({ key: c.id, label: c.label, width: 120 })),
]);
const headerGroups = computed<DataHeaderGroup[]>(() => [{ label: '', span: 2 }, ...columnGroups(permColumns.value)]);
const allRow: RoleRow = { id: ALL_ID, role_name: 'All roles on this page', role_desc: '', permission: {} };
const visible = computed(() => table.visibleRows.value);
const tableRows = computed<RoleRow[]>(() =>
  visible.value.length && page.canWrite.value ? [allRow, ...visible.value] : visible.value,
);
// "All roles on this page" and Check all act on the page shown (legacy: the page's rows).
const roleIds = computed(() => visible.value.map((r) => r.id));
const permOf = (id: string) => permColumns.value.find((c) => c.id === id);
const colState = (id: string) => columnState(page.draft.value, roleIds.value, id);
const everything = computed(
  () => permColumns.value.length > 0 && permColumns.value.every((c) => colState(c.id) === 'all'),
);
const cellText = (row: RoleRow, column: DataColumn): string =>
  column.key === 'role_name' ? row.role_name : column.key === 'role_desc' ? row.role_desc : '';
const checkLabel = (row: RoleRow, id: string): string => {
  const c = permOf(id);
  const what = c ? `${c.group} ${c.label}` : id;
  return row.id === ALL_ID ? `${what} for all roles on this page` : `${what} for ${row.role_name}`;
};

const total = computed(() => table.total.value);
const changedCount = computed(() => page.changed.value.length);
const errorStatus = computed(
  () => (roles.error.value as { response?: { status?: number } } | null)?.response?.status ?? null,
);
const stale = computed(() => page.filtersChanged.value && !roles.isLoading.value);

function goBack(): void {
  const back = (window.history.state as { back?: unknown } | null)?.back;
  if (typeof back === 'string') router.back();
  else void router.push('/');
}

const description = computed(() =>
  page.menu.value ? `Choose which roles can use ${page.menu.value.label}.` : 'Choose which roles can use a menu.',
);
const exportOpen = ref(false);
const notify = (message: string): void => {
  session.toastError(message);
};
</script>

<template>
  <div class="role-perm jv-page">
    <UiPageHeader title="User Role Permission Menu" :description="description">
      <template #actions>
        <UiButton icon="chevron-left" @click="goBack">Back</UiButton>
      </template>
    </UiPageHeader>

    <UiCard v-if="!page.menu.value">
      <UiEmptyState
        variant="first-time"
        title="This menu has no permissions to configure"
        description="Open this page from a report's Config Permission button."
      >
        <template #action>
          <RouterLink to="/" class="jv-button">Go to Home</RouterLink>
        </template>
      </UiEmptyState>
    </UiCard>

    <template v-else>
      <UiCard>
        <RoleFiltersForm
          v-model="page.filters.value"
          :columns="permColumns"
          :searching="roles.isLoading.value"
          @search="page.search"
          @reset="page.reset"
        />
      </UiCard>

      <UiCard v-if="!roles.applied.value">
        <UiEmptyState
          variant="first-time"
          title="Press Search to see the roles"
          description="Lists every role with its permissions for this menu. Filter by role or permission first if you like."
        />
      </UiCard>

      <UiCard v-else class="role-perm__card">
        <div class="role-perm__toolbar">
          <div class="role-perm__menu">
            <span class="role-perm__menu-label">Menu</span>
            <strong>{{ page.menu.value.label }}</strong>
            <span v-if="!roles.isLoading.value" class="role-perm__total"
              >{{ table.rowCount.value.toLocaleString('en-US') }} role(s)</span
            >
          </div>
          <div class="role-perm__actions">
            <UiButton icon="download" @click="exportOpen = true">CSV</UiButton>
            <template v-if="page.canWrite.value">
              <UiButton
                :icon="everything ? 'minus' : 'check'"
                :disabled="!page.rows.value.length"
                @click="page.setAll(roleIds, !everything)"
              >
                {{ everything ? 'Uncheck all on this page' : 'Check all on this page' }}
              </UiButton>
              <UiButton
                variant="primary"
                icon="check"
                :loading="page.saving.value"
                :disabled="!changedCount"
                @click="page.save"
              >
                Save<template v-if="changedCount"> ({{ changedCount }})</template>
              </UiButton>
            </template>
          </div>
        </div>

        <UiStaleNotice v-if="stale" class="role-perm__stale" />
        <p v-if="changedCount" class="role-perm__unsaved" role="status">
          {{ changedCount }} role(s) with unsaved changes. Changes are kept while you move between pages; save them
          before searching again or leaving.
        </p>
        <p v-else-if="!page.canWrite.value" class="role-perm__readonly">
          You can view these permissions. Changing them needs write access to User Roles.
        </p>

        <UiErrorState v-if="roles.status.value === 'error'" :status="errorStatus" @retry="roles.retry" />
        <template v-else>
          <UiDataTable
            :highlight="table.keyword.value"
            class="role-perm__table"
            :columns="columns"
            :header-groups="headerGroups"
            :rows="tableRows"
            :loading="roles.isLoading.value"
            :sort="table.sort.value"
            :cell-text="cellText"
            :cell-class="(row: RoleRow) => (row.id === ALL_ID ? 'role-perm__all' : undefined)"
            caption="Role permissions"
            @update:sort="(v: DataSort | null) => table.setSort(v)"
          >
            <template #toolbar>
              <UiTableSearch
                :model-value="table.keyword.value"
                :matching="table.total.value"
                :total="table.rowCount.value"
                label="Search roles"
                @update:model-value="table.setKeyword"
              />
            </template>
            <template #cell="{ row, column, text }">
              <span v-if="!permOf(column.key)" class="role-perm__text">{{ text }}</span>
              <div v-else class="role-perm__check">
                <PermissionCheck
                  v-if="row.id === ALL_ID"
                  :checked="colState(column.key) === 'all'"
                  :mixed="colState(column.key) === 'some'"
                  :label="checkLabel(row, column.key)"
                  @change="(v: boolean) => page.setAll(roleIds, v, column.key)"
                />
                <PermissionCheck
                  v-else
                  :checked="Boolean(page.draft.value[row.id]?.[column.key])"
                  :label="checkLabel(row, column.key)"
                  :disabled="!page.canWrite.value"
                  @change="(v: boolean) => page.setGrant(row.id, column.key, v)"
                />
              </div>
            </template>
            <template #empty>
              <UiEmptyState
                v-if="table.keyword.value.trim()"
                variant="first-time"
                title="No roles match the search"
                description="Change or clear the search to see more roles."
              />
              <UiEmptyState v-else title="No roles match these filters" @clear-filters="page.reset" />
            </template>
          </UiDataTable>
          <UiPagination
            v-if="total"
            :page="table.page.value"
            :page-size="table.pageSize.value"
            :total="total"
            :max-page-size="MAX_PAGE_SIZE"
            label="Role pages"
            @update:page="(v: number) => table.setPage(v)"
            @update:page-size="(v: number) => table.setPageSize(v)"
            @notice="notify"
          />
        </template>
      </UiCard>

      <UiConfirmDialog
        v-model:open="page.discardOpen.value"
        title="Discard unsaved changes?"
        :message="`${changedCount} role(s) have permission changes that are not saved.`"
        confirm-label="Discard changes"
        cancel-label="Keep editing"
        danger
        @confirm="page.confirmDiscard"
        @cancel="page.cancelDiscard"
      />
      <ExportDialog v-model:open="exportOpen" :plan="page.exportPlan.value" />
    </template>
  </div>
</template>

<style scoped lang="scss">
.role-perm__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-3);
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--jv-space-3);
}

.role-perm__menu {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: baseline;
  color: var(--jv-color-text-strong);
}

.role-perm__menu-label,
.role-perm__total {
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.role-perm__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
}

.role-perm__unsaved,
.role-perm__readonly {
  margin: 0 0 var(--jv-space-3);
  padding: var(--jv-space-2) var(--jv-space-3);
  border-radius: var(--jv-radius-sm);
  font-size: var(--jv-font-size-sm);
}

.role-perm__unsaved {
  border-left: 3px solid var(--jv-color-warning);
  background: var(--jv-color-warning-bg);
  color: var(--jv-color-text-strong);
}

.role-perm__readonly {
  background: var(--jv-color-bg-subtle);
  color: var(--jv-color-text-muted);
}

.role-perm__check {
  display: flex;
  justify-content: center;
}

.role-perm__text {
  white-space: normal;
  overflow-wrap: break-word;
}

.role-perm__table :deep(th),
.role-perm__table :deep(td) {
  vertical-align: middle;
}

// Permission column labels are centred over their checkboxes.
.role-perm__table :deep(thead tr:last-child th:nth-child(n + 3)),
.role-perm__table :deep(.ui-table__group) {
  text-align: center;
}

.role-perm__table :deep(.role-perm__all) {
  background: var(--jv-color-bg-subtle);
  font-weight: var(--jv-font-weight-heading);
}

.role-perm__stale {
  margin: 0 0 var(--jv-space-3);
}
</style>
