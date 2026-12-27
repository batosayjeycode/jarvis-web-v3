// Change-password rules, legacy parity (view/change-password.vue doSave and the policy box).
import type { ChangePasswordBody, PasswordPolicy } from '../api/password';

export const CHANGE_PASSWORD_MESSAGES = {
  empty: 'Old Password or New Password or Password Confirmation should not be empty !!',
  mismatch: 'Password Confirmation should be the same as Password',
  succeeded: 'Update Password Succeed',
  failed: 'Update Password failed',
} as const;

/** The toast to show before sending, or null when the form may be sent. */
export function validateChangePassword(form: ChangePasswordBody): string | null {
  if (!form.old_password || !form.user_password || !form.password_confirmation) return CHANGE_PASSWORD_MESSAGES.empty;
  if (form.user_password !== form.password_confirmation) return CHANGE_PASSWORD_MESSAGES.mismatch;
  return null;
}

const shown = (v: PasswordPolicy[keyof PasswordPolicy]): string => (v === null || v === undefined ? '' : String(v));

/** The policy lines shown after a rejected change. "0" or empty reuse limit reads "All". */
export function passwordPolicyLines(policy: PasswordPolicy): string[] {
  const reuse = policy.last_password_not_allowed;
  // Legacy: `(v != '0' && v) || 'All'` (loose compare: 0 and '0' both mean All).
  const reuseLabel =
    reuse !== null && reuse !== undefined && String(reuse) !== '0' && reuse !== '' ? String(reuse) : 'All';
  return [
    `*[${shown(policy.characters)}] minimum number of characters in the password`,
    `*[${shown(policy.lowercase)}] minimum number of lowercase letters in the password`,
    `*[${shown(policy.uppercase)}] minimum number of uppercase letters in the password`,
    `*[${shown(policy.numeric)}] minimum number of numbers in the password`,
    `*[${shown(policy.special)}] minimum number of unique special characters in the password (e.g., ! @ # $ % ^ & * .)`,
    `*[${reuseLabel}] previous passwords cannot be reused`,
    '*No spaces allowed',
    '*No character repeated three or more times in a row',
  ];
}
