// Legacy view/change-password.vue rules (doSave checks, policy box, endpoints).
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { createHttpClient } from '@/platform/http';
import { changePassword, fetchPasswordPolicy } from '@/features/auth/api/password';
import {
  CHANGE_PASSWORD_MESSAGES,
  passwordPolicyLines,
  validateChangePassword,
} from '@/features/auth/model/change-password';

const form = (old_password: string, user_password: string, password_confirmation: string) => ({
  old_password,
  user_password,
  password_confirmation,
});

describe('validateChangePassword', () => {
  it('requires all three fields', () => {
    expect(validateChangePassword(form('', 'a', 'a'))).toBe(CHANGE_PASSWORD_MESSAGES.empty);
    expect(validateChangePassword(form('o', '', 'a'))).toBe(CHANGE_PASSWORD_MESSAGES.empty);
    expect(validateChangePassword(form('o', 'a', ''))).toBe(CHANGE_PASSWORD_MESSAGES.empty);
  });

  it('requires the confirmation to match, after the empty check', () => {
    expect(validateChangePassword(form('o', 'a', 'b'))).toBe(CHANGE_PASSWORD_MESSAGES.mismatch);
    expect(validateChangePassword(form('o', 'a', 'a'))).toBeNull();
  });
});

describe('passwordPolicyLines', () => {
  it('fills the limits from the policy', () => {
    const lines = passwordPolicyLines({
      characters: 8,
      lowercase: '1',
      uppercase: 1,
      numeric: 1,
      special: 1,
      last_password_not_allowed: 3,
    });
    expect(lines[0]).toBe('*[8] minimum number of characters in the password');
    expect(lines[1]).toBe('*[1] minimum number of lowercase letters in the password');
    expect(lines[5]).toBe('*[3] previous passwords cannot be reused');
    expect(lines).toHaveLength(8);
  });

  it.each([[0], ['0'], [''], [null], [undefined]])('reuse limit %j reads "All" (legacy loose compare)', (v) => {
    expect(passwordPolicyLines({ last_password_not_allowed: v })[5]).toBe('*[All] previous passwords cannot be reused');
  });

  it('missing limits render empty brackets instead of "undefined"', () => {
    expect(passwordPolicyLines({})[0]).toBe('*[] minimum number of characters in the password');
  });
});

describe('password endpoints', () => {
  function client(respond: (c: InternalAxiosRequestConfig) => unknown) {
    const calls: InternalAxiosRequestConfig[] = [];
    const http = createHttpClient({
      baseURL: 'https://api.jarvis.test',
      getContext: () => ({ token: 't', activeCountry: 'id', href: 'https://jarvis.test/change-password' }),
      onUnauthorized: () => undefined,
      onTimeoutDialog: () => undefined,
      toastError: () => undefined,
    });
    const adapter: AxiosAdapter = (c) => {
      calls.push(c);
      return Promise.resolve({ status: 200, statusText: 'OK', headers: {}, config: c, data: respond(c) });
    };
    http.defaults.adapter = adapter;
    return { http, calls };
  }

  it('reads the policy from data, tolerating an unexpected shape', async () => {
    const ok = client(() => ({ data: { characters: 8, extra: true } }));
    expect(await fetchPasswordPolicy(ok.http)).toEqual({ characters: 8 });
    expect(ok.calls[0]?.url).toBe('/password-policy-configs/error-message');
    expect(await fetchPasswordPolicy(client(() => ({ data: { characters: {} } })).http)).toEqual({});
    expect(await fetchPasswordPolicy(client(() => ({})).http)).toEqual({});
  });

  it('PUTs the form to /users/:id/password and succeeds only on success: true', async () => {
    const ok = client(() => ({ success: true }));
    expect(await changePassword(ok.http, 'u1', form('o', 'n', 'n'))).toBe(true);
    expect(ok.calls[0]?.method).toBe('put');
    expect(ok.calls[0]?.url).toBe('/users/u1/password');
    expect(JSON.parse(String(ok.calls[0]?.data))).toMatchObject(form('o', 'n', 'n'));
    expect(await changePassword(client(() => ({ success: 'yes' })).http, 'u1', form('o', 'n', 'n'))).toBe(false);
  });
});
