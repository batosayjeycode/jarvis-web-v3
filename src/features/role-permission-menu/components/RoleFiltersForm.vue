<script setup lang="ts">
// Filter form (legacy: a search box above each column). Role name and description match any part, case
// ignored; each permission can be required granted or not granted. Only Search applies it.
import { computed, ref } from 'vue';
import { UiButton, UiFormField, UiInput, UiSelect, type SelectOption } from '@/ui/primitives';
import type { PermissionColumn } from '../model/menu';
import type { Grant, RoleFilters } from '../model/query';

const model = defineModel<RoleFilters>({ required: true });
const props = defineProps<{ columns: readonly PermissionColumn[]; searching: boolean }>();
const emit = defineEmits<{ search: []; reset: [] }>();

const GRANT_OPTIONS: SelectOption[] = [
  { value: 'any', label: 'Any' },
  { value: '1', label: 'Granted' },
  { value: '-1', label: 'Not granted' },
];

const text = (key: 'roleName' | 'roleDesc') =>
  computed<string>({
    get: () => model.value[key],
    set: (v) => {
      model.value = { ...model.value, [key]: v };
    },
  });
const roleName = text('roleName');
const roleDesc = text('roleDesc');

const grantOf = (id: string): string => String(model.value.grants[id] ?? 'any');
function setGrant(id: string, value: string | null): void {
  const grants = Object.fromEntries(Object.entries(model.value.grants).filter(([k]) => k !== id));
  if (value === '1' || value === '-1') grants[id] = Number(value) as Grant;
  model.value = { ...model.value, grants };
}

const activeGrants = computed(() => Object.keys(model.value.grants).length);
const showGrants = ref(activeGrants.value > 0);
const multiKey = computed(() => new Set(props.columns.map((c) => c.key)).size > 1);
const grantLabel = (c: PermissionColumn): string => (multiKey.value ? `${c.group}: ${c.label}` : c.label);
</script>

<template>
  <form class="role-filters" novalidate @submit.prevent="emit('search')">
    <div class="role-filters__grid">
      <UiFormField label="Role Name">
        <UiInput v-model="roleName" placeholder="Any role" />
      </UiFormField>
      <UiFormField label="Role Description">
        <UiInput v-model="roleDesc" placeholder="Any description" />
      </UiFormField>
    </div>

    <button
      type="button"
      class="role-filters__toggle"
      :aria-expanded="showGrants"
      aria-controls="role-filters-grants"
      @click="showGrants = !showGrants"
    >
      Filter by permission
      <span v-if="activeGrants" class="role-filters__count">{{ activeGrants }}</span>
      <span aria-hidden="true">{{ showGrants ? '−' : '+' }}</span>
    </button>
    <div v-show="showGrants" id="role-filters-grants" class="role-filters__grants">
      <UiFormField v-for="c in columns" :key="c.id" :label="grantLabel(c)">
        <UiSelect
          :model-value="grantOf(c.id)"
          :options="GRANT_OPTIONS"
          size="sm"
          @update:model-value="(v: string | null) => setGrant(c.id, v)"
        />
      </UiFormField>
    </div>

    <div class="role-filters__actions">
      <UiButton type="submit" variant="primary" icon="search" :loading="searching">Search</UiButton>
      <UiButton type="button" icon="refresh" @click="emit('reset')">Reset</UiButton>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.role-filters__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--jv-space-3) var(--jv-space-4);

  @include bp.up(tablet) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include bp.up(desktop) {
    grid-template-columns: repeat(2, minmax(0, 320px));
  }
}

.role-filters__toggle {
  display: inline-flex;
  gap: var(--jv-space-2);
  align-items: center;
  margin-top: var(--jv-space-3);
  padding: var(--jv-space-1) 0;
  border: 0;
  background: none;
  color: var(--jv-color-action-primary);
  font: inherit;
  font-weight: var(--jv-font-weight-heading);
  cursor: pointer;
}

.role-filters__count {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--jv-color-action-primary);
  color: var(--jv-color-text-inverse);
  font-size: var(--jv-font-size-sm);
}

.role-filters__grants {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--jv-space-3) var(--jv-space-4);
  margin-top: var(--jv-space-2);
}

.role-filters__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin-top: var(--jv-space-4);
  padding-top: var(--jv-space-4);
  border-top: 1px solid var(--jv-color-border-subtle);
}
</style>
