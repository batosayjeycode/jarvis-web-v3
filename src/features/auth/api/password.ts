// Change-password endpoints (legacy view/change-password.vue, store/resources getPasswordPolicyConfiguration).
import { z } from 'zod';
import type { HttpClient } from '@/platform/http';

const limit = z.union([z.number(), z.string()]).nullish();

/** GET /password-policy-configs/error-message → `data`. Unknown fields are ignored. */
export const passwordPolicySchema = z.object({
  characters: limit,
  lowercase: limit,
  uppercase: limit,
  numeric: limit,
  special: limit,
  last_password_not_allowed: limit,
});
export type PasswordPolicy = z.infer<typeof passwordPolicySchema>;

export async function fetchPasswordPolicy(http: HttpClient): Promise<PasswordPolicy> {
  const response = await http.get<{ data?: unknown }>('/password-policy-configs/error-message', {
    skipCancellation: true,
  });
  const parsed = passwordPolicySchema.safeParse(response.data.data ?? {});
  return parsed.success ? parsed.data : {};
}

export interface ChangePasswordBody {
  old_password: string;
  user_password: string;
  password_confirmation: string;
}

/** PUT /users/:id/password. `true` only when the backend answers `success: true`. */
export async function changePassword(http: HttpClient, userId: string, body: ChangePasswordBody): Promise<boolean> {
  const response = await http.put<{ success?: unknown }>(`/users/${encodeURIComponent(userId)}/password`, body);
  return response.data.success === true;
}
