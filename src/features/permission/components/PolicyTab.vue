<script setup lang="ts">
// Password Policy Config tab (legacy permission.vue `section=password-policy-config`): one row per rule with
// what its value means, and Edit in a dialog (legacy opened update-password-policy-configuration.vue). A legacy
// edit link (`id_password_policy_configuration`) opens that row's dialog. Phones get one card per rule instead of
// the table (the sentences would otherwise push Edit off screen).
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  UiButton,
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiFormField,
  UiInput,
  UiModal,
  type DataColumn,
} from '@/ui/primitives';
import { usePolicyTab } from '../composables/usePolicyTab';
import {
  meaningOf,
  POLICY_COLUMNS,
  policyCellText,
  ruleOf,
  valueProblem,
  type PolicyRow,
} from '../model/password-policy';

const tab = usePolicyTab();
const route = useRoute();
const router = useRouter();

const TABLET_QUERY = '(min-width: 768px)'; // breakpoints.scss `tablet`
const tabletList = typeof window.matchMedia === 'function' ? window.matchMedia(TABLET_QUERY) : null;
const isTablet = ref(tabletList?.matches ?? true);
const onTabletChange = (e: MediaQueryListEvent): void => {
  isTablet.value = e.matches;
};
tabletList?.addEventListener('change', onTabletChange);
onBeforeUnmount(() => tabletList?.removeEventListener('change', onTabletChange));

const columns = computed<DataColumn[]>(() =>
  tab.canEdit.value ? [...POLICY_COLUMNS] : POLICY_COLUMNS.filter((c) => c.key !== 'action'),
);
const text = (row: PolicyRow, column: DataColumn): string => policyCellText(row, column.key);
const errorStatus = computed(
  () => (tab.error.value as { response?: { status?: number } } | null)?.response?.status ?? null,
);

// Edit dialog: the value is a draft until Save; the sentence under it follows what is typed.
const editing = ref<PolicyRow | null>(null);
const draft = ref('');
const touched = ref(false);
const editOpen = computed({
  get: () => editing.value !== null,
  set: (open: boolean) => {
    if (!open && !tab.savingId.value) editing.value = null;
  },
});
const problem = computed(() => (editing.value ? valueProblem(editing.value.key, draft.value) : null));
const preview = computed(() => (editing.value && !problem.value ? meaningOf(editing.value.key, draft.value) : ''));
const unchanged = computed(() => editing.value !== null && draft.value.trim() === editing.value.value.trim());
function startEdit(row: PolicyRow): void {
  editing.value = row;
  draft.value = row.value;
  touched.value = false;
}
async function confirmEdit(): Promise<void> {
  touched.value = true;
  const row = editing.value;
  if (!row || problem.value) return;
  if (unchanged.value) {
    editing.value = null;
    return;
  }
  if (await tab.save(row, draft.value)) editing.value = null;
}

// A legacy edit link lands here (route table redirect) with the row's id: open it once the rows are in, then
// drop the id from the URL so a reload or Back does not open it again.
const LEGACY_ID = 'id_password_policy_configuration';
watch(
  () => [tab.rows.value, route.query[LEGACY_ID]] as const,
  ([rows, id]) => {
    if (typeof id !== 'string' || rows.length === 0) return;
    const row = rows.find((r) => r.id === id);
    if (row && tab.canEdit.value) startEdit(row);
    const { [LEGACY_ID]: _drop, ...rest } = route.query;
    void router.replace({ query: rest });
  },
  { immediate: true },
);
</script>

<template>
  <div class="policy-tab">
    <p class="policy-tab__intro">
      These rules apply when anyone sets or changes a Jarvis password. Every password also has no spaces and no
      character three or more times in a row.
    </p>
    <UiErrorState v-if="tab.error.value" :status="errorStatus" @retry="tab.retry" />
    <UiEmptyState
      v-else-if="!tab.isLoading.value && tab.rows.value.length === 0"
      variant="first-time"
      title="No password rules"
      description="No password policy is set up for Jarvis."
    />
    <ul v-else-if="!isTablet && !tab.isLoading.value" class="policy-cards" aria-label="Password policy">
      <li v-for="row in tab.rows.value" :key="row.id" class="policy-card">
        <div class="policy-card__head">
          <span class="policy-tab__rule">
            <span class="policy-tab__label">{{ ruleOf(row.key).label }}</span>
            <code class="policy-tab__key">{{ row.key }}</code>
          </span>
          <strong class="policy-tab__value">{{ row.value }}</strong>
        </div>
        <p v-if="meaningOf(row.key, row.value)" class="policy-card__meaning">{{ meaningOf(row.key, row.value) }}</p>
        <UiButton
          v-if="tab.canEdit.value"
          size="sm"
          icon="edit"
          :aria-label="`Edit ${ruleOf(row.key).label}`"
          :disabled="tab.savingId.value !== null"
          @click="startEdit(row)"
        >
          Edit
        </UiButton>
      </li>
    </ul>
    <UiDataTable
      v-else
      :columns="columns"
      :rows="tab.rows.value"
      :cell-text="text"
      :loading="tab.isLoading.value"
      :skeleton-rows="7"
      caption="Password policy"
    >
      <template #cell="{ row, column, text: cell }">
        <span v-if="column.key === 'rule'" class="policy-tab__rule">
          <span class="policy-tab__label">{{ cell }}</span>
          <code class="policy-tab__key">{{ row.key }}</code>
        </span>
        <strong v-else-if="column.key === 'value'" class="policy-tab__value">{{ cell }}</strong>
        <span v-else-if="column.key === 'meaning'" class="policy-tab__meaning">{{ cell || '—' }}</span>
        <UiButton
          v-else-if="column.key === 'action'"
          size="sm"
          icon="edit"
          :aria-label="`Edit ${ruleOf(row.key).label}`"
          :disabled="tab.savingId.value !== null"
          @click="startEdit(row)"
        >
          Edit
        </UiButton>
        <template v-else>{{ cell }}</template>
      </template>
    </UiDataTable>

    <UiModal
      v-model:open="editOpen"
      :title="editing ? `Edit ${ruleOf(editing.key).label}` : 'Edit'"
      size="sm"
      :persistent="tab.savingId.value !== null"
    >
      <form v-if="editing" id="policy-edit-form" novalidate @submit.prevent="confirmEdit">
        <p class="policy-tab__now">
          Now: <strong>{{ editing.value }}</strong>
          <span v-if="meaningOf(editing.key, editing.value)"> · {{ meaningOf(editing.key, editing.value) }}</span>
        </p>
        <UiFormField
          label="New value"
          required
          v-bind="{ ...(touched && problem ? { error: problem } : {}), ...(preview ? { hint: preview } : {}) }"
        >
          <UiInput
            v-model="draft"
            type="number"
            inputmode="numeric"
            :min="ruleOf(editing.key).min"
            step="1"
            required
            :invalid="touched && !!problem"
            @blur="touched = true"
          />
        </UiFormField>
        <p class="policy-tab__applies">Applies the next time a password is set or a user signs in.</p>
      </form>
      <template #footer>
        <UiButton :disabled="tab.savingId.value !== null" @click="editOpen = false">Cancel</UiButton>
        <UiButton
          type="submit"
          form="policy-edit-form"
          variant="primary"
          :loading="tab.savingId.value !== null"
          :disabled="!!problem"
        >
          Save
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<style scoped lang="scss">
.policy-tab__intro,
.policy-tab__applies {
  margin: 0 0 var(--jv-space-4);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.policy-tab__applies {
  margin: var(--jv-space-3) 0 0;
}

.policy-tab__rule {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.policy-tab__label {
  color: var(--jv-color-text-strong);
  font-weight: var(--jv-font-weight-heading);
}

.policy-tab__key {
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
}

.policy-tab__value {
  font-size: var(--jv-font-size-h4);
  font-variant-numeric: tabular-nums;
}

.policy-tab__meaning {
  display: block;
  min-width: 240px;
  max-width: 520px;
  color: var(--jv-color-text-muted);
  white-space: normal;
}

.policy-cards {
  display: grid;
  gap: var(--jv-space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.policy-card {
  display: grid;
  gap: var(--jv-space-2);
  justify-items: start;
  padding: var(--jv-space-3) var(--jv-space-4);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-md);
}

.policy-card__head {
  display: flex;
  gap: var(--jv-space-3);
  align-items: flex-start;
  justify-content: space-between;
  width: 100%;
}

.policy-card__meaning {
  margin: 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.policy-tab__now {
  margin: 0 0 var(--jv-space-3);
  color: var(--jv-color-text-muted);
}
</style>
