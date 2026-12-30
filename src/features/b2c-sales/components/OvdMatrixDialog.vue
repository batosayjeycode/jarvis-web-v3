<script setup lang="ts">
// "Order Value Distribution Matrix": the value ranges the OVD chart counts orders in. Add and Edit open one
// form above the list (one range at a time); Delete asks first.
import { computed, ref } from 'vue';
import { formatPrice } from '@/platform/format/number';
import {
  UiButton,
  UiConfirmDialog,
  UiDataTable,
  UiEmptyState,
  UiErrorState,
  UiFormField,
  UiInput,
  UiModal,
  type DataColumn,
} from '@/ui/primitives';
import type { OvdRange } from '../api/sales-operation';
import type { OvdMatrix } from '../composables/useOvdMatrix';
import { draftOf, emptyDraft, rangeIssues, validateDraft, type RangeDraft } from '../model/ovd-matrix';

const props = defineProps<{ matrix: OvdMatrix }>();
const m = props.matrix;

const editing = ref<string | null | undefined>(undefined); // undefined: no form; null: adding; id: editing
const draft = ref<RangeDraft>(emptyDraft());
const problem = ref('');
const deleting = ref<OvdRange | null>(null);
const deleteOpen = computed({
  get: () => deleting.value !== null,
  set: (v: boolean) => {
    if (!v) deleting.value = null;
  },
});

const rows = computed(() => m.ranges.data.value ?? []);
const issues = computed(() => rangeIssues(rows.value, (n) => formatPrice(n)));
const columns = computed<DataColumn[]>(() => [
  { key: 'label', label: 'Order Value Distribution Label' },
  { key: 'from', label: 'From Value', align: 'end' },
  { key: 'to', label: 'To Value', align: 'end' },
  ...(m.canEdit.value || m.canDelete.value ? [{ key: 'actions', label: 'Action' }] : []),
]);
const cellText = (row: OvdRange, column: DataColumn): string =>
  column.key === 'from'
    ? formatPrice(row.from)
    : column.key === 'to'
      ? formatPrice(row.to)
      : column.key === 'label'
        ? row.label
        : '';

function startAdd(): void {
  editing.value = null;
  draft.value = emptyDraft();
  problem.value = '';
}
function startEdit(row: OvdRange): void {
  editing.value = row.id;
  draft.value = draftOf(row);
  problem.value = '';
}
function cancel(): void {
  editing.value = undefined;
  problem.value = '';
}
async function save(): Promise<void> {
  const checked = validateDraft(draft.value);
  if ('error' in checked) {
    problem.value = checked.error;
    return;
  }
  problem.value = '';
  if (await m.save(editing.value ?? null, checked.value)) editing.value = undefined;
}
async function confirmDelete(): Promise<void> {
  const row = deleting.value;
  if (!row) return;
  await m.remove(row);
  deleting.value = null;
  if (editing.value === row.id) editing.value = undefined;
}
const patch = (key: keyof RangeDraft, value: string): void => {
  draft.value = { ...draft.value, [key]: value };
};
</script>

<template>
  <UiModal v-model:open="m.open.value" title="Order Value Distribution Matrix" size="lg" :persistent="m.busy.value">
    <p class="ovd-matrix__intro">
      Orders are counted in the range that holds their total paid; both bounds are included.
    </p>
    <ul v-if="issues.length" class="ovd-matrix__issues" aria-label="Range warnings">
      <li v-for="(i, n) in issues" :key="n">{{ i.text }}</li>
    </ul>

    <form v-if="editing !== undefined" class="ovd-matrix__form" novalidate @submit.prevent="save">
      <h3 class="ovd-matrix__form-title">{{ editing === null ? 'Add range' : 'Edit range' }}</h3>
      <div class="ovd-matrix__fields">
        <UiFormField label="Order Value Distribution Label" required>
          <UiInput :model-value="draft.label" required @update:model-value="patch('label', $event)" />
        </UiFormField>
        <UiFormField label="From Value" required>
          <UiInput :model-value="draft.from" inputmode="numeric" required @update:model-value="patch('from', $event)" />
        </UiFormField>
        <UiFormField label="To Value" required>
          <UiInput :model-value="draft.to" inputmode="numeric" required @update:model-value="patch('to', $event)" />
        </UiFormField>
      </div>
      <p v-if="problem" class="ovd-matrix__problem" role="alert">{{ problem }}</p>
      <div class="ovd-matrix__form-actions">
        <UiButton type="submit" variant="primary" :loading="m.busy.value">Save</UiButton>
        <UiButton :disabled="m.busy.value" @click="cancel">Cancel</UiButton>
      </div>
    </form>

    <UiErrorState v-if="m.ranges.isError.value" @retry="m.ranges.refetch()" />
    <UiEmptyState
      v-else-if="m.ranges.isSuccess.value && !rows.length"
      variant="first-time"
      title="No ranges yet"
      description="Without ranges, Order Value Distribution has nothing to count."
    />
    <UiDataTable
      v-else
      :columns="columns"
      :rows="rows"
      :loading="m.ranges.isPending.value"
      :skeleton-rows="4"
      :cell-text="cellText"
      caption="Order value ranges"
    >
      <template #cell="{ row, column, text }">
        <span v-if="column.key === 'actions'" class="ovd-matrix__row-actions">
          <UiButton v-if="m.canEdit.value" size="sm" :disabled="m.busy.value" @click="startEdit(row)">Edit</UiButton>
          <UiButton
            v-if="m.canDelete.value"
            size="sm"
            variant="danger"
            :disabled="m.busy.value"
            @click="deleting = row"
          >
            Delete
          </UiButton>
        </span>
        <template v-else>{{ text }}</template>
      </template>
    </UiDataTable>

    <template #footer>
      <UiButton v-if="m.canAdd.value && editing === undefined" variant="primary" icon="plus" @click="startAdd">
        Add New
      </UiButton>
      <UiButton :disabled="m.busy.value" @click="m.open.value = false">Close</UiButton>
    </template>
  </UiModal>

  <UiConfirmDialog
    v-model:open="deleteOpen"
    title="Delete this range?"
    :message="`“${deleting?.label ?? ''}” will be deleted, and Order Value Distribution stops counting its orders.`"
    confirm-label="Delete"
    danger
    :loading="m.busy.value"
    @confirm="confirmDelete"
  />
</template>

<style scoped lang="scss">
.ovd-matrix__intro {
  margin: 0 0 var(--jv-space-3);
  color: var(--jv-color-text-muted);
}

.ovd-matrix__issues {
  margin: 0 0 var(--jv-space-3);
  padding: var(--jv-space-2) var(--jv-space-3) var(--jv-space-2) var(--jv-space-6);
  border-left: 3px solid var(--jv-color-status-warning);
  background: var(--jv-color-bg-subtle);
}

.ovd-matrix__form {
  margin-bottom: var(--jv-space-4);
  padding: var(--jv-space-3);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-md);
}

.ovd-matrix__form-title {
  margin: 0 0 var(--jv-space-2);
  font-size: var(--jv-font-size-base);
}

.ovd-matrix__fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: var(--jv-space-3);
}

.ovd-matrix__problem {
  margin: var(--jv-space-2) 0 0;
  color: var(--jv-color-text-danger);
}

.ovd-matrix__form-actions,
.ovd-matrix__row-actions {
  display: flex;
  gap: var(--jv-space-2);
}

.ovd-matrix__form-actions {
  margin-top: var(--jv-space-3);
}
</style>
