// Session resolution after GET /auth/me — legacy parity (spec 01 §4, fixture auth.session.json → me).

import type { RolePermissions } from '@/platform/rbac';

export interface CountryGrant {
  readonly code: string;
  /** Display name from the backend (the switcher's label). */
  readonly name?: string;
}

export interface Session {
  readonly role_permission?: RolePermissions | null;
  /** The live list of permitted countries (source of truth). */
  readonly country_code?: readonly CountryGrant[] | null;
}

export type User = Readonly<Record<string, unknown>> & { readonly token?: string; readonly email?: string };

/** `session.country_code`, else the raw role_permission copy, else none (DE-11952). */
export function permittedCountries(session: Session): string[] {
  const fallback = session.role_permission?.['country-permission.country-code'] as unknown;
  const list = session.country_code ?? (Array.isArray(fallback) ? (fallback as CountryGrant[]) : []);
  return list.map((c) => c.code);
}

/** First permitted of [URL ?country_code, stored country] → else first permitted → else 'id'. */
export function resolveActiveCountry(
  permitted: readonly string[],
  urlCountry: string | null | undefined,
  storedCountry: string | null | undefined,
): string {
  return [urlCountry, storedCountry].find((c): c is string => !!c && permitted.includes(c)) ?? permitted[0] ?? 'id';
}

/** Stored user merged with the `me` user, without `role_id`. */
export function mergeUser(stored: User | null, fromMe: User): User {
  const { role_id: _roleId, ...rest } = { ...stored, ...fromMe };
  return rest;
}
