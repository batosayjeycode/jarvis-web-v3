// Page state for General Config > User Role Permission Menu (each report's "Config Permission" link),
// following ADR-014 / ADR-015:
//   filters   the form; Search loads every matching role (in chunks) and writes the filters to the URL.
//   table     sort and paging run in memory over the loaded roles.
//   draft     the checkboxes, for every loaded role, so edits survive paging. Save sends the changed roles
//             and records what was saved, so the grid stays current with no new request.
// Search, Reset or leaving the page with unsaved changes asks first (legacy dropped them silently).

import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { sameQuery } from '@/platform/url';
import { useClientDataset, type ClientDataset } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import type { ExportPlan } from '@/platform/export';
import { ENDPOINT, fetchAllRoles, ROLE_KEY, saveRoles } from '../api/roles';
import { menuOf, type Menu } from '../model/menu';
import {
  emptyFilters,
  filterOf,
  filtersFromQuery,
  filtersToQuery,
  listParams,
  sameFilters,
  type RoleFilters,
} from '../model/query';
import { bulkPayload, changedRoles, draftOf, type Draft, type RoleRow } from '../model/roles';

/** One submitted search. */
export interface AppliedRoles {
  menu: Menu;
  filters: RoleFilters;
  params: { filter: string; permission: string[] };
}

export interface RolePermissionMenu {
  /** Null when `menu_name` names no configurable menu. */
  menu: ComputedRef<Menu | null>;
  canWrite: ComputedRef<boolean>;
  /** The filter form (Search applies it). */
  filters: Ref<RoleFilters>;
  roles: SearchQuery<AppliedRoles, RoleRow[]>;
  filtersChanged: ComputedRef<boolean>;
  /** Loaded roles with what this page saved applied. */
  rows: ComputedRef<RoleRow[]>;
  table: ClientDataset<RoleRow>;
  draft: Ref<Draft>;
  /** Roles with unsaved changes. */
  changed: ComputedRef<RoleRow[]>;
  saving: Ref<boolean>;
  /** An action waiting for the user to discard unsaved changes. */
  discardOpen: Ref<boolean>;
  setGrant: (roleId: string, columnId: string, value: boolean) => void;
  /** Sets one column (or, without an id, every column) for the given roles. */
  setAll: (roleIds: readonly string[], value: boolean, columnId?: string) => void;
  search: () => void;
  reset: () => void;
  save: () => Promise<void>;
  confirmDiscard: () => Promise<void>;
  cancelDiscard: () => void;
  exportPlan: ComputedRef<ExportPlan | null>;
}

export function useRolePermissionMenu(): RolePermissionMenu {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();
  const http = () => session.http();

  const canWrite = computed(() => hasAccess(session.state.session, ROLE_KEY, 'write'));
  const country = computed(() => session.state.activeCountry ?? 'id');
  const menu = computed(() => {
    const name = route.query.menu_name;
    return menuOf(typeof name === 'string' ? name : '');
  });

  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    return typeof code === 'string' && code ? { country_code: code } : {};
  };
  const urlForm = (m: Menu, f: RoleFilters) => ({ ...baseQuery(), ...filtersToQuery(m, f) });

  const filters = ref<RoleFilters>(menu.value ? filtersFromQuery(route.query, menu.value) : emptyFilters());
  watch(
    () => route.query,
    (query) => {
      const m = menu.value;
      if (!m || sameQuery(urlForm(m, filters.value), query)) return; // our own Search wrote it
      filters.value = filtersFromQuery(query, m);
    },
  );

  const roles = useSearchQuery<AppliedRoles, RoleRow[]>({
    key: (a) => ['general-config', 'user-roles', 'permission-menu', country.value, a.menu.name, a.params],
    fetch: (a, signal) => fetchAllRoles(http(), a.params, signal),
    // Another country or menu: the results do not apply; back to the initial state.
    scope: () => [country.value, menu.value?.name],
  });
  const filtersChanged = computed(() => {
    const a = roles.applied.value;
    return a !== null && !sameFilters(a.filters, filters.value);
  });

  // What this page saved since the search, by role id: the rows show it without a new request.
  const saved = shallowRef<Record<string, RoleRow['permission']>>({});
  const loaded = computed(() => roles.data.value ?? []);
  const rows = computed(() =>
    loaded.value.map((r) => (saved.value[r.id] ? { ...r, permission: { ...r.permission, ...saved.value[r.id] } } : r)),
  );
  const table = useClientDataset<RoleRow>(loaded, {
    valueFor: (row, key) => (key === 'role_desc' ? row.role_desc : row.role_name),
    searchText: (row) => [row.role_name, row.role_desc],
  });
  const columns = computed(() => roles.applied.value?.menu.columns ?? []);

  const draft = ref<Draft>({});
  watch(
    () => roles.data.value,
    () => {
      saved.value = {};
      draft.value = draftOf(rows.value, columns.value);
      table.resetView();
    },
  );
  const changed = computed(() => changedRoles(rows.value, draft.value, columns.value));

  function setGrant(roleId: string, columnId: string, value: boolean): void {
    const current = draft.value[roleId];
    if (!current || !canWrite.value) return;
    draft.value = { ...draft.value, [roleId]: { ...current, [columnId]: value } };
  }
  function setAll(roleIds: readonly string[], value: boolean, columnId?: string): void {
    if (!canWrite.value) return;
    const ids = columnId ? [columnId] : columns.value.map((c) => c.id);
    const next: Draft = { ...draft.value };
    for (const roleId of roleIds) {
      const grants = next[roleId];
      if (grants) next[roleId] = { ...grants, ...Object.fromEntries(ids.map((id) => [id, value])) };
    }
    draft.value = next;
  }

  // Unsaved changes: Search, Reset and leaving the page ask first.
  const discardOpen = ref(false);
  let pending: (() => Promise<unknown>) | null = null;
  let leaving = false;
  const ask = (then: () => Promise<unknown>): void => {
    pending = then;
    discardOpen.value = true;
  };
  const unlessDirty = (action: () => Promise<unknown>): void => {
    if (changed.value.length) ask(action);
    else void action();
  };
  onBeforeRouteLeave((to) => {
    if (leaving || !changed.value.length) return true;
    ask(async () => {
      leaving = true;
      try {
        await router.push(to.fullPath);
      } finally {
        leaving = false;
      }
    });
    return false;
  });
  async function confirmDiscard(): Promise<void> {
    discardOpen.value = false;
    draft.value = draftOf(rows.value, columns.value);
    const then = pending;
    pending = null;
    if (then) await then();
  }
  function cancelDiscard(): void {
    discardOpen.value = false;
    pending = null;
  }
  const onUnload = (event: BeforeUnloadEvent): void => {
    if (changed.value.length) event.preventDefault();
  };
  onMounted(() => {
    window.addEventListener('beforeunload', onUnload);
  });
  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', onUnload);
  });

  async function runSearch(): Promise<void> {
    const m = menu.value;
    if (!m || roles.isLoading.value) return;
    const f = filters.value;
    const query = urlForm(m, f);
    if (!sameQuery(query, route.query)) await router.replace({ path: route.path, query });
    await roles.submit({ menu: m, filters: f, params: listParams(m, f) });
  }
  function search(): void {
    unlessDirty(runSearch);
  }
  function reset(): void {
    unlessDirty(async () => {
      const m = menu.value;
      filters.value = emptyFilters();
      roles.clear();
      if (m) await router.replace({ path: route.path, query: { ...baseQuery(), menu_name: m.name } });
    });
  }

  const saving = ref(false);
  async function save(): Promise<void> {
    const m = roles.applied.value?.menu;
    const toSave = changed.value;
    if (!m || saving.value || !canWrite.value || !toSave.length) return;
    saving.value = true;
    try {
      const body = bulkPayload(m, toSave, draft.value);
      await saveRoles(http(), body);
      saved.value = { ...saved.value, ...Object.fromEntries(body.data.map((r) => [r._id, r.permission])) };
      session.toastSuccess('Permissions saved.');
    } catch {
      session.toastError('The permissions could not be saved. Please try again.');
    } finally {
      saving.value = false;
    }
  }

  // CSV (legacy: always offered): one row per user of the matching roles, with this menu's permissions.
  const exportPlan = computed<ExportPlan | null>(() => {
    const a = roles.applied.value;
    if (!a) return null;
    return {
      fileName: `User Role Permission Menu - ${a.menu.name}`,
      roleKey: ROLE_KEY,
      action: 'read',
      formats: ['csv'],
      server: {
        request: () => ({
          url: ENDPOINT,
          params: {
            filter: JSON.stringify(filterOf(a.menu, a.filters)),
            listMenuPermission: JSON.stringify(a.menu.permissions),
          },
        }),
      },
    };
  });

  return {
    menu,
    canWrite,
    filters,
    roles,
    filtersChanged,
    rows,
    table,
    draft,
    changed,
    saving,
    discardOpen,
    setGrant,
    setAll,
    search,
    reset,
    save,
    confirmDiscard,
    cancelDiscard,
    exportPlan,
  };
}
