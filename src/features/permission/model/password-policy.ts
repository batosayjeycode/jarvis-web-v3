// Password Policy Config tab (legacy permission.vue `section=password-policy-config` and
// update-password-policy-configuration.vue): the rules jarvis-api applies to passwords, one row per key in
// jarvis_global_configs. Each key gets a plain name and a sentence saying what its value does (legacy showed the
// raw key and value only).
//
// How jarvis-api uses them (helpers/commonHelper validatePassword / isForceUpdatePassword, users.js):
//   characters                 minimum length
//   lowercase/uppercase/numeric/special   at least this many of each (special: ! @ # $ % ^ & * .)
//   password_expiry_days       a password older than this many days must be changed at the next login
//   last_password_not_allowed  how many recent passwords cannot be reused; 0 means every previous one
// The API only refuses an empty or negative value. v3 also requires a whole number and at least 1 for the length
// and the expiry (an expiry of 0 would make every user change their password daily).

import type { DataColumn } from '@/ui/primitives';

export interface PolicyRow {
  /** The config id as text (UiDataTable ids are strings); the API takes it in the URL. */
  id: string;
  key: string;
  value: string;
}

export interface PolicyRule {
  label: string;
  /** Smallest value v3 accepts. */
  min: number;
  /** What a value means, in a sentence. */
  meaning: (n: number) => string;
}

const plural = (n: number, one: string, many: string): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const atLeast = (what: string, one: string, many: string) => (n: number) =>
  n === 0 ? `${what} are not required.` : `Passwords need at least ${plural(n, one, many)}.`;

export const POLICY_RULES: Readonly<Record<string, PolicyRule>> = {
  characters: {
    label: 'Minimum length',
    min: 1,
    meaning: (n) => `Passwords need at least ${plural(n, 'character', 'characters')}.`,
  },
  lowercase: {
    label: 'Lowercase letters',
    min: 0,
    meaning: atLeast('Lowercase letters', 'lowercase letter (a–z)', 'lowercase letters (a–z)'),
  },
  uppercase: {
    label: 'Uppercase letters',
    min: 0,
    meaning: atLeast('Uppercase letters', 'uppercase letter (A–Z)', 'uppercase letters (A–Z)'),
  },
  numeric: {
    label: 'Numbers',
    min: 0,
    meaning: atLeast('Numbers', 'number (0–9)', 'numbers (0–9)'),
  },
  special: {
    label: 'Special characters',
    min: 0,
    meaning: atLeast(
      'Special characters',
      'special character (! @ # $ % ^ & * .)',
      'special characters (! @ # $ % ^ & * .)',
    ),
  },
  password_expiry_days: {
    label: 'Password expiry',
    min: 1,
    meaning: (n) => `Users must change their password when it is more than ${plural(n, 'day', 'days')} old.`,
  },
  last_password_not_allowed: {
    label: 'Password reuse',
    min: 0,
    meaning: (n) =>
      n === 0
        ? 'No previous password can be used again.'
        : `The last ${plural(n, 'password', 'passwords')} cannot be used again.`,
  },
};

const titleCase = (key: string): string =>
  key
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** The rule for a key; an unknown key keeps legacy's title-cased name and only needs a whole number. */
export const ruleOf = (key: string): PolicyRule =>
  POLICY_RULES[key] ?? { label: titleCase(key), min: 0, meaning: () => '' };

const WHOLE = /^\d+$/;

/** The value as a number, or null when it is not a whole number. */
export function wholeNumber(raw: string): number | null {
  const trimmed = raw.trim();
  return WHOLE.test(trimmed) ? Number(trimmed) : null;
}

/** Why a new value cannot be saved, or null. */
export function valueProblem(key: string, raw: string): string | null {
  const rule = ruleOf(key);
  if (raw.trim() === '') return `Enter a value for ${rule.label}.`;
  const n = wholeNumber(raw);
  if (n === null) return 'Use a whole number (0, 1, 2 …).';
  if (n < rule.min) return `${rule.label} must be at least ${String(rule.min)}.`;
  if (n > 9999) return 'Use a number up to 9,999.';
  return null;
}

/** The sentence for a row's value; '' when the value is not a whole number (shown as stored). */
export function meaningOf(key: string, raw: string): string {
  const n = wholeNumber(raw);
  return n === null ? '' : ruleOf(key).meaning(n);
}

export const POLICY_COLUMNS: readonly DataColumn[] = [
  { key: 'rule', label: 'Rule' },
  { key: 'value', label: 'Value', align: 'end' },
  { key: 'meaning', label: 'What it means' },
  { key: 'action', label: 'Action' },
];

export function policyCellText(row: PolicyRow, key: string): string {
  switch (key) {
    case 'rule':
      return ruleOf(row.key).label;
    case 'value':
      return row.value;
    case 'meaning':
      return meaningOf(row.key, row.value);
    default:
      return '';
  }
}
