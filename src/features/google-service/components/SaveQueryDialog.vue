<script setup lang="ts">
// Save Query (legacy modal-save-query): names the generated query and stores it.
import { ref, watch } from 'vue';
import { UiButton, UiFormField, UiInput, UiModal } from '@/ui/primitives';

const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ saving: boolean; save: (name: string) => Promise<boolean> }>();

const name = ref('');
const error = ref<string | null>(null);
watch(open, (now) => {
  if (now) {
    name.value = '';
    error.value = null;
  }
});

async function submit(): Promise<void> {
  if (!name.value.trim()) {
    error.value = 'Enter a name for the query.';
    return;
  }
  error.value = null;
  if (await props.save(name.value)) open.value = false;
}
</script>

<template>
  <UiModal v-model:open="open" title="Save query" size="sm" :persistent="saving">
    <form novalidate @submit.prevent="submit">
      <UiFormField label="Query name" :error="error" required>
        <UiInput v-model="name" required :invalid="Boolean(error)" />
      </UiFormField>
    </form>
    <template #footer="{ close }">
      <UiButton :disabled="saving" @click="close">Close</UiButton>
      <UiButton variant="primary" icon="check" :loading="saving" @click="submit">Save</UiButton>
    </template>
  </UiModal>
</template>
