<script setup lang="ts">
// User Role tab (legacy permission.vue `section=user-role`): every matching role, with Edit, Permission,
// Copy As and Delete. Delete asks first and only applies to a role no user has (legacy rule).
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ExportDialog } from '@/app/export';
import {
  UiButton,
  UiConfirmDialog,
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiFormField,
  UiIcon,
  UiInput,
  UiModal,
  UiPagination,
  UiResultBar,
  UiStaleNotice,
  UiStatus,
  type DataColumn,
  type DataSort,
  UiTableSearch,
} from '@/ui/primitives';
import { useRolesTab } from '../composables/useRolesTab';
import { ROLE_COLUMNS, ROLE_FILTERS, roleCellText, type RoleListRow } from '../model/rows';
import TabFiltersForm from './TabFiltersForm.vue';

const tab = useRolesTab();
const { search, table } = tab;
const exportOpen = ref(false);
const PRIMARY = ['role_name', 'role_desc', 'is_monitored'];

const hasActions = computed(
  () => tab.canEdit.value || tab.canPermission.value || tab.canCopy.value || tab.canDelete.value,
);
const columns = computed<DataColumn[]>(() =>
  hasActions.value ? [...ROLE_COLUMNS] : ROLE_COLUMNS.filter((c) => c.key !== 'action'),
);
const fmt = (n: number): string => n.toLocaleString('en-US');
const errorStatus = computed(
  () => (search.error.value as { response?: { status?: number } } | null)?.response?.status ?? null,
);
const stale = computed(() => tab.filtersChanged.value && !search.isLoading.value);
const resultsAt = computed(() => (search.status.value === 'success' ? search.updatedAt.value : null));
const total = computed(() => table.total.value);

const valuesModel = computed({
  get: () => tab.values.value,
  set: (v) => {
    tab.values.value = v;
  },
});
const sortModel = computed<DataSort | null>({
  get: () => table.sort.value,
  set: (v) => {
    table.setSort(v);
  },
});
const pageModel = computed({
  get: () => table.page.value,
  set: (v: number) => {
    table.setPage(v);
  },
});
const pageSizeModel = computed({
  get: () => table.pageSize.value,
  set: (v: number) => {
    table.setPageSize(v);
  },
});
const text = (row: RoleListRow, column: DataColumn): string => roleCellText(row, column.key, tab.timeZone.value);

// Copy As (legacy modal-user-role-copy): the new name defaults to "<name> copy".
const copying = ref<RoleListRow | null>(null);
const copyName = ref('');
const copyOpen = computed({
  get: () => copying.value !== null,
  set: (open: boolean) => {
    if (!open && !tab.busyId.value) copying.value = null;
  },
});
function startCopy(role: RoleListRow): void {
  copying.value = role;
  copyName.value = `${role.role_name} copy`;
}
async function confirmCopy(): Promise<void> {
  const role = copying.value;
  if (!role) return;
  if (await tab.copy(role, copyName.value)) copying.value = null;
}

const deleting = ref<RoleListRow | null>(null);
const deleteOpen = computed({
  get: () => deleting.value !== null,
  set: (open: boolean) => {
    if (!open && !tab.busyId.value) deleting.value = null;
  },
});
async function confirmDelete(): Promise<void> {
  const role = deleting.value;
  if (!role) return;
  await tab.remove(role);
  deleting.value = null;
}
const inUse = (role: RoleListRow): boolean => role.total_user_applied !== 0;
</script>

<template>
  <div class="roles-tab">
    <TabFiltersForm
      v-model="valuesModel"
      :fields="ROLE_FILTERS"
      :primary="PRIMARY"
      :searching="search.isLoading.value"
      :can-export="tab.canExport.value"
      :has-results="search.status.value === 'success' && table.rowCount.value > 0"
      id-prefix="roles"
      :time-zone="tab.timeZone.value"
      @search="tab.submit"
      @reset="tab.reset"
      @export="exportOpen = true"
    />
    <hr class="roles-tab__rule" />

    <UiResultBar :updated-at="resultsAt" :stale="stale">
      <p class="roles-tab__count" aria-live="polite">
        <template v-if="search.status.value === 'success'">{{ fmt(table.rowCount.value) }} roles</template>
      </p>
    </UiResultBar>
    <UiStaleNotice v-if="stale" />

    <UiEmptyState
      v-if="search.status.value === 'idle'"
      variant="first-time"
      title="Press Search to see the roles"
      description="Leave the filters empty to list every role, or narrow them down first."
    />
    <UiErrorState v-else-if="search.status.value === 'error'" :status="errorStatus" @retry="search.retry" />
    <UiEmptyState
      v-else-if="search.status.value === 'success' && table.rowCount.value === 0"
      variant="no-match"
      title="No roles match"
      description="Try fewer filters."
      @clear-filters="tab.reset"
    />
    <template v-else>
      <UiDataTable
        v-model:sort="sortModel"
        :highlight="table.keyword.value"
        :columns="columns"
        :rows="table.visibleRows.value"
        :cell-text="text"
        :loading="search.isLoading.value"
        caption="User roles"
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
        <template #cell="{ row, column, text: cell }">
          <UiStatus
            v-if="column.key === 'is_monitored' && cell"
            :tone="cell === 'Active' ? 'success' : 'neutral'"
            :label="cell"
          />
          <div v-else-if="column.key === 'action'" class="roles-tab__actions">
            <RouterLink
              v-if="tab.canEdit.value"
              :to="{ path: '/general-config/user-role/update', query: { id: row.id } }"
              class="jv-button jv-button--sm"
              :aria-label="`Edit ${row.role_name}`"
            >
              <UiIcon name="edit" :size="14" />
              Edit
            </RouterLink>
            <RouterLink
              v-if="tab.canPermission.value"
              :to="`/general-config/user-role/permission/${encodeURIComponent(row.id)}`"
              class="jv-button jv-button--sm"
              :aria-label="`Permission for ${row.role_name}`"
            >
              <UiIcon name="cogs" :size="14" />
              Permission
            </RouterLink>
            <UiButton
              v-if="tab.canCopy.value"
              size="sm"
              icon="copy"
              :aria-label="`Copy As ${row.role_name}`"
              :disabled="tab.busyId.value !== null"
              @click="startCopy(row)"
            >
              Copy As
            </UiButton>
            <UiButton
              v-if="tab.canDelete.value"
              size="sm"
              icon="trash"
              variant="danger"
              :aria-label="`Delete ${row.role_name}`"
              :title="inUse(row) ? 'Only a role no user has can be deleted' : undefined"
              :disabled="inUse(row) || tab.busyId.value !== null"
              :loading="tab.busyId.value === row.id && deleting !== null"
              @click="deleting = row"
            >
              Delete
            </UiButton>
          </div>
          <template v-else>{{ cell }}</template>
        </template>
      </UiDataTable>
      <UiPagination
        v-if="total > 0"
        v-model:page="pageModel"
        v-model:page-size="pageSizeModel"
        :total="total"
        label="User role pages"
        :max-page-size="100"
        @notice="tab.notify"
      />
    </template>

    <UiModal v-model:open="copyOpen" title="Copy role" size="sm" :persistent="tab.busyId.value !== null">
      <form id="copy-role-form" novalidate @submit.prevent="confirmCopy">
        <p class="roles-tab__copy-note">
          The new role gets the permissions of <strong>{{ copying?.role_name }}</strong>. No user is assigned to it.
        </p>
        <UiFormField label="New role name" required>
          <UiInput v-model="copyName" required />
        </UiFormField>
      </form>
      <template #footer>
        <UiButton :disabled="tab.busyId.value !== null" @click="copyOpen = false">Cancel</UiButton>
        <UiButton
          type="submit"
          form="copy-role-form"
          variant="primary"
          :loading="tab.busyId.value !== null"
          :disabled="!copyName.trim()"
        >
          Copy
        </UiButton>
      </template>
    </UiModal>

    <UiConfirmDialog
      v-model:open="deleteOpen"
      title="Delete this role?"
      :message="`“${deleting?.role_name ?? ''}” will be deleted. This cannot be undone here.`"
      confirm-label="Delete"
      danger
      :loading="tab.busyId.value !== null"
      @confirm="confirmDelete"
      @cancel="deleting = null"
    />
    <ExportDialog v-model:open="exportOpen" :plan="tab.exportPlan.value" />
  </div>
</template>

<style scoped lang="scss">
.roles-tab__rule {
  margin: var(--jv-space-4) 0;
  border: 0;
  border-top: 1px solid var(--jv-color-border);
}

.roles-tab__count {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.roles-tab__actions {
  display: flex;
  flex-wrap: nowrap;
  gap: var(--jv-space-2);
}

.roles-tab__copy-note {
  margin: 0 0 var(--jv-space-3);
}
</style>
