<script setup lang="ts">
// The confirm step of every export (legacy "Download CSV / Excel" modal): file name, format, and, for a
// background export, the email the backend also sends the file to. It tells the user which strategy will
// run, then hands the choice to the export store.
import { computed, ref, watch } from 'vue';
import { useSessionStore } from '@/app/session';
import { chooseStrategy, isValidEmail, ExportLimitError, type ExportFormat, type ExportPlan } from '@/platform/export';
import { UiButton, UiFormField, UiIcon, UiInput, UiModal } from '@/ui/primitives';
import { formatPrice } from '@/platform/format/number';
import { useExportStore } from './store';

const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ plan: ExportPlan | null }>();

const session = useSessionStore();
const exports = useExportStore();

const FORMAT_LABEL: Record<ExportFormat, string> = { csv: 'CSV', xlsx: 'Excel' };

const format = ref<ExportFormat>('csv');
const fileName = ref('');
const email = ref('');
const error = ref<string | null>(null);
const emailError = ref<string | null>(null);
const busy = ref(false);

watch(
  () => [open.value, props.plan] as const,
  ([isOpen, plan]) => {
    if (!isOpen || !plan) return;
    format.value = plan.formats[0] ?? 'csv';
    fileName.value = plan.fileName;
    const userEmail = session.state.user?.email;
    email.value = typeof userEmail === 'string' ? userEmail : '';
    error.value = null;
    emailError.value = null;
  },
  { immediate: true },
);

const strategy = computed(() => (props.plan ? chooseStrategy(props.plan, format.value) : 'client'));
const rowCount = computed(() => props.plan?.client?.rowCount() ?? 0);
const note = computed(() =>
  strategy.value === 'client'
    ? `Downloads right away from the ${formatPrice(rowCount.value)} row(s) already loaded.`
    : 'Prepared on the server. It downloads here when ready and is also sent to your email.',
);

async function submit(): Promise<void> {
  const plan = props.plan;
  if (!plan || busy.value) return;
  error.value = null;
  emailError.value = null;
  if (strategy.value === 'server' && !isValidEmail(email.value)) {
    emailError.value = 'Enter a valid email address.';
    return;
  }
  busy.value = true;
  try {
    const ran = await exports.run(plan, { format: format.value, fileName: fileName.value, email: email.value });
    open.value = false;
    if (ran === 'server') session.toastSuccess('Export started. It downloads here when ready.');
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return;
    error.value =
      e instanceof ExportLimitError || e instanceof Error ? e.message : 'The export failed. Please try again.';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UiModal v-model:open="open" title="Export data" size="sm" :persistent="busy">
    <form class="export-dialog" novalidate @submit.prevent="submit">
      <UiFormField label="File name">
        <UiInput v-model="fileName" />
      </UiFormField>

      <fieldset v-if="plan && plan.formats.length > 1" class="export-dialog__formats">
        <legend class="export-dialog__legend">Format</legend>
        <label v-for="f in plan.formats" :key="f" class="export-dialog__format" :class="{ 'is-on': format === f }">
          <input v-model="format" type="radio" name="export-format" :value="f" />
          <span>{{ FORMAT_LABEL[f] }}</span>
        </label>
      </fieldset>

      <p class="export-dialog__note" :class="`export-dialog__note--${strategy}`" data-testid="export-strategy">
        <UiIcon :name="strategy === 'client' ? 'download' : 'info'" :size="16" />
        <span>{{ note }}</span>
      </p>

      <UiFormField v-if="strategy === 'server'" label="Email" :error="emailError" required>
        <UiInput v-model="email" type="email" required :invalid="Boolean(emailError)" />
      </UiFormField>

      <p v-if="error" class="export-dialog__error" role="alert">{{ error }}</p>
    </form>

    <template #footer="{ close }">
      <UiButton :disabled="busy" @click="close">Cancel</UiButton>
      <UiButton variant="primary" icon="download" :loading="busy" @click="submit">Download</UiButton>
    </template>
  </UiModal>
</template>

<style scoped lang="scss">
.export-dialog {
  display: grid;
  gap: var(--jv-space-4);
}

.export-dialog__formats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  margin: 0;
  padding: 0;
  border: 0;
}

.export-dialog__legend {
  width: 100%;
  margin-bottom: var(--jv-space-2);
  padding: 0;
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-sm);
  font-weight: 500;
}

.export-dialog__format {
  display: inline-flex;
  flex: 1;
  gap: var(--jv-space-2);
  align-items: center;
  min-height: var(--jv-control-height);
  padding: 0 var(--jv-space-3);
  border: 1px solid var(--jv-color-border-input);
  border-radius: var(--jv-radius-sm);
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-sm);
  cursor: pointer;
  transition:
    border-color var(--jv-motion-fast),
    background-color var(--jv-motion-fast);

  input {
    margin: 0;
    accent-color: var(--jv-color-action-primary);
  }

  &:hover {
    border-color: var(--jv-color-border-hover);
  }

  &.is-on {
    border-color: var(--jv-color-action-primary);
    background: color-mix(in srgb, var(--jv-color-action-primary) 6%, var(--jv-color-bg-surface));
  }

  &:focus-within {
    outline: 2px solid var(--jv-color-focus-ring);
    outline-offset: 2px;
  }
}

.export-dialog__note {
  display: flex;
  gap: var(--jv-space-2);
  align-items: flex-start;
  margin: 0;
  padding: var(--jv-space-3);
  border-radius: var(--jv-radius-sm);
  background: var(--jv-color-bg-subtle);
  color: var(--jv-color-text-primary);
  font-size: var(--jv-font-size-sm);

  :deep(svg) {
    flex: none;
    margin-top: 2px;
    color: var(--jv-color-action-primary);
  }
}

.export-dialog__error {
  margin: 0;
  color: var(--jv-color-text-danger);
  font-size: var(--jv-font-size-sm);
}
</style>
