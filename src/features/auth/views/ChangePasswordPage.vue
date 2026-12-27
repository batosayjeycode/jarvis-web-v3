<script setup lang="ts">
// Forced password change (legacy view/change-password.vue, spec 01 §6). Reachable only while the
// session is flagged isChangePassword; success logs out so the user signs in with the new password.
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { UiButton, UiCard, UiFormField, UiInput } from '@/ui/primitives';
import { changePassword, fetchPasswordPolicy, type ChangePasswordBody } from '../api/password';
import { CHANGE_PASSWORD_MESSAGES, passwordPolicyLines, validateChangePassword } from '../model/change-password';

const session = useSessionStore();
const router = useRouter();

if (!session.state.isChangePassword) void router.push('/');

const policy = useQuery({
  queryKey: ['password-policy'],
  queryFn: () => fetchPasswordPolicy(session.http()),
  staleTime: Number.POSITIVE_INFINITY, // legacy fetched it once per session
});

const form = reactive<ChangePasswordBody>({ old_password: '', user_password: '', password_confirmation: '' });
const saving = ref(false);
const rejected = ref(false);

const FIELDS: { key: keyof ChangePasswordBody; label: string; autocomplete: string }[] = [
  { key: 'old_password', label: 'Old Password', autocomplete: 'current-password' },
  { key: 'user_password', label: 'New Password', autocomplete: 'new-password' },
  { key: 'password_confirmation', label: 'Password Confirmation', autocomplete: 'new-password' },
];

async function save(): Promise<void> {
  const problem = validateChangePassword(form);
  if (problem) {
    session.toastError(problem);
    return;
  }
  if (saving.value) return;
  saving.value = true;
  rejected.value = false;
  try {
    const userId = session.state.user?.['_id'];
    const ok = typeof userId === 'string' && userId ? await changePassword(session.http(), userId, { ...form }) : false;
    if (ok) {
      session.toastSuccess(CHANGE_PASSWORD_MESSAGES.succeeded);
      session.logout();
      return;
    }
    session.toastError(CHANGE_PASSWORD_MESSAGES.failed);
    rejected.value = true;
  } catch {
    // The HTTP layer already showed the error toast (legacy interceptor parity).
    rejected.value = true;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <UiCard title="Change Password" :heading-level="2">
    <p class="jv-change-password__lead">Your password has expired, please change your password</p>

    <ul v-if="rejected" class="jv-change-password__policy" role="alert">
      <li>Your password must follow below policy:</li>
      <li v-for="line in passwordPolicyLines(policy.data.value ?? {})" :key="line">{{ line }}</li>
    </ul>

    <form class="jv-change-password__form" novalidate @submit.prevent="save">
      <UiFormField v-for="field in FIELDS" :key="field.key" :label="field.label" required>
        <UiInput
          v-model="form[field.key]"
          type="password"
          revealable
          :name="field.key"
          :autocomplete="field.autocomplete"
          :invalid="rejected"
        />
      </UiFormField>
      <div class="jv-change-password__actions">
        <UiButton type="submit" variant="primary" icon="check" :loading="saving">Save</UiButton>
      </div>
    </form>
  </UiCard>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.jv-change-password__lead {
  color: var(--jv-color-text-primary);
  font-weight: 600;
}

.jv-change-password__form,
.jv-change-password__policy {
  @include bp.up(laptop) {
    max-width: 50%;
  }
}

.jv-change-password__form {
  display: grid;
  gap: var(--jv-space-4);
}

.jv-change-password__policy {
  margin: 0 0 var(--jv-space-4);
  padding: 10px 20px;
  border: 1px solid var(--jv-color-status-danger);
  background: var(--jv-color-bg-danger-subtle);
  color: var(--jv-color-text-danger);
  list-style: none;

  li + li {
    margin-top: 5px;
  }
}

.jv-change-password__actions {
  text-align: right;
}
</style>
