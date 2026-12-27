// Home page model (legacy view/home.vue): greeting, profile summary, shortcut tiles (menus flagged `dashboard`),
// and a directory of every report the session can open, built from the same sidebar the shell shows.
import type { MenuNode, MenuShortcut } from '@/features/navigation';

export type Greeting = 'Good morning' | 'Good afternoon' | 'Good evening';

export const greeting = (hour: number): Greeting =>
  hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

type User = Readonly<Record<string, unknown>> | null;

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Display name: login `name`, then the profile first/last name, then the username. */
export function displayName(user: User): string {
  if (!user) return '';
  const full = [text(user['user_profile_firstname']), text(user['user_profile_lastname'])].filter(Boolean).join(' ');
  return text(user['name']) || full || text(user['user_name']) || text(user['email']) || text(user['user_email']);
}

export const firstName = (user: User): string => displayName(user).split(/\s+/)[0] ?? '';

export function initials(name: string): string {
  const parts = name.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

export const avatarUrl = (user: User): string | null => text(user?.['user_profile_picture']) || null;

export const emailOf = (user: User): string => text(user?.['email']) || text(user?.['user_email']);

export const roleOf = (user: User): string => text(user?.['role_name']) || text(user?.['role']);

/** Legacy home address: country, province, city, district names of the first address, comma-joined. */
export function formatAddress(address: unknown): string {
  if (!Array.isArray(address)) return text(address);
  const first: unknown = address[0];
  if (!first || typeof first !== 'object') return '';
  const record = first as Record<string, unknown>;
  return ['country', 'province', 'city', 'district']
    .map((key) => {
      const part = record[key];
      return part && typeof part === 'object' ? text((part as Record<string, unknown>)['name']) : '';
    })
    .filter(Boolean)
    .join(', ');
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "1990-05-17" (optionally with a time) → "17 May 1990"; anything else is shown as given. */
export function formatBirthDate(value: unknown): string {
  const raw = text(value);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  return m && month ? `${String(Number(m[3]))} ${month} ${m[1]}` : raw;
}

export interface ProfileField {
  label: string;
  value: string;
}

/** Legacy list (Username, Email, Date Of Birth, Address, Role); fields without a value are left out. */
export function profileFields(user: User): ProfileField[] {
  if (!user) return [];
  return [
    { label: 'Username', value: text(user['user_name']) },
    { label: 'Email', value: emailOf(user) },
    { label: 'Date of birth', value: formatBirthDate(user['date_of_birth']) },
    { label: 'Address', value: formatAddress(user['address']) },
    { label: 'Role', value: roleOf(user) },
  ].filter((f) => f.value !== '');
}

/** Shortcut tiles: shown menus flagged `dashboard`, in menu order. */
export const quickAccess = (shortcuts: readonly MenuShortcut[]): MenuShortcut[] => shortcuts.filter((s) => s.dashboard);

export interface DirectoryLink {
  name: string;
  route: string;
}

export interface DirectoryGroup {
  /** A second-level menu that has its own sub-menus; null for links directly under the section. */
  name: string | null;
  links: DirectoryLink[];
}

export interface DirectorySection {
  name: string;
  icon: string | undefined;
  groups: DirectoryGroup[];
  count: number;
}

/** Every report the sidebar shows, grouped by section. Home itself (a top-level link) is left out. */
export function reportDirectory(sidebar: readonly MenuNode[]): DirectorySection[] {
  const sections: DirectorySection[] = [];
  for (const top of sidebar) {
    if (!top.childrens?.length) continue;
    const direct: DirectoryLink[] = [];
    const nested: DirectoryGroup[] = [];
    for (const child of top.childrens) {
      if (!child.show) continue;
      if (child.route) direct.push({ name: child.name, route: child.route });
      else if (child.childrens?.length) {
        const links = child.childrens
          .filter((g): g is MenuNode & { route: string } => !!g.show && !!g.route)
          .map((g) => ({ name: g.name, route: g.route }));
        if (links.length) nested.push({ name: child.name, links });
      }
    }
    const groups = [...(direct.length ? [{ name: null, links: direct }] : []), ...nested];
    const count = groups.reduce((n, g) => n + g.links.length, 0);
    if (count) sections.push({ name: top.name, icon: top.icon, groups, count });
  }
  return sections;
}

const fold = (s: string): string => s.toLocaleLowerCase('en').normalize('NFKD');

/**
 * Directory narrowed to a search: a section or group whose name matches keeps all its links; otherwise only the
 * matching links stay. Empty sections and groups are dropped.
 */
export function filterDirectory(sections: readonly DirectorySection[], query: string): DirectorySection[] {
  const q = fold(query.trim());
  if (!q) return [...sections];
  const out: DirectorySection[] = [];
  for (const section of sections) {
    if (fold(section.name).includes(q)) {
      out.push(section);
      continue;
    }
    const groups = section.groups
      .map((g) =>
        g.name && fold(g.name).includes(q) ? g : { ...g, links: g.links.filter((l) => fold(l.name).includes(q)) },
      )
      .filter((g) => g.links.length > 0);
    const count = groups.reduce((n, g) => n + g.links.length, 0);
    if (count) out.push({ ...section, groups, count });
  }
  return out;
}

export const reportCount = (sections: readonly DirectorySection[]): number => sections.reduce((n, s) => n + s.count, 0);

/** Legacy clock: "Monday, 28 December 2026" and "14:05:09" (24-hour, device time). */
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n: number): string => String(n).padStart(2, '0');
export const clockDate = (d: Date): string =>
  `${WEEKDAYS[d.getDay()] ?? ''}, ${pad(d.getDate())} ${MONTHS[d.getMonth()] ?? ''} ${String(d.getFullYear())}`;
export const clockTime = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

/** Share of the day gone by, 0–100, rounded down: 12:00 → 50. */
export const dayProgress = (d: Date): number =>
  Math.floor(((d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86_400) * 100);

/**
 * Hero photo (landscape, about 1440 × 810, under 250 kB). Optional: without the file the hero shows its gradient and
 * drifting light only.
 *
 * Current file: "Four small glass dropper bottles of skincare serum on a black table" by Ela De Pure,
 * https://unsplash.com/photos/skincare-serum-bottles-on-table-dj5YQHoATSk, Unsplash License (free, commercial use, no
 * attribution required). Cropped to 16:9 and resized to 1440 px. Note: the bottle labels show third-party brands.
 */
export const HOME_PHOTO = '/img/home-showcase.jpg';
