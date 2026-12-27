import type { MenuNode, MenuShortcut } from '@/features/navigation';
import {
  clockDate,
  clockTime,
  dayProgress,
  displayName,
  filterDirectory,
  firstName,
  formatAddress,
  formatBirthDate,
  greeting,
  initials,
  profileFields,
  quickAccess,
  reportCount,
  reportDirectory,
} from '@/features/home/model/home';

describe('greeting', () => {
  it.each([
    [0, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [17, 'Good afternoon'],
    [18, 'Good evening'],
    [23, 'Good evening'],
  ])('%i h → %s', (hour, text) => {
    expect(greeting(hour)).toBe(text);
  });
});

describe('profile', () => {
  it('name: login name, then profile first/last name, then username, then email', () => {
    expect(displayName({ name: 'Ana Putri', user_name: 'ana' })).toBe('Ana Putri');
    expect(displayName({ user_profile_firstname: 'Ana', user_profile_lastname: 'Putri', user_name: 'ana' })).toBe(
      'Ana Putri',
    );
    expect(displayName({ user_name: 'ana' })).toBe('ana');
    expect(displayName({ user_email: 'ana@example.test' })).toBe('ana@example.test');
    expect(displayName(null)).toBe('');
    expect(firstName({ name: 'Ana Putri' })).toBe('Ana');
  });

  it('initials from a name or an email; "?" when nothing is known', () => {
    expect(initials('Ana Putri')).toBe('AP');
    expect(initials('ana.putri@example.test')).toBe('AP');
    expect(initials('ana')).toBe('A');
    expect(initials('')).toBe('?');
  });

  it('address as legacy: country, province, city, district names of the first address', () => {
    expect(
      formatAddress([
        {
          country: { name: 'Indonesia' },
          province: { name: 'DKI Jakarta' },
          city: null,
          district: { name: 'Setiabudi' },
        },
        { country: { name: 'Vietnam' } },
      ]),
    ).toBe('Indonesia, DKI Jakarta, Setiabudi');
    expect(formatAddress([])).toBe('');
    expect(formatAddress('Jl. Example 1')).toBe('Jl. Example 1');
    expect(formatAddress(undefined)).toBe('');
  });

  it('birth date "YYYY-MM-DD" → "D Month YYYY"; other values as given', () => {
    expect(formatBirthDate('1990-05-07')).toBe('7 May 1990');
    expect(formatBirthDate('1990-12-31T00:00:00.000Z')).toBe('31 December 1990');
    expect(formatBirthDate('07/05/1990')).toBe('07/05/1990');
    expect(formatBirthDate('1990-13-01')).toBe('1990-13-01');
    expect(formatBirthDate(null)).toBe('');
  });

  it('fields in legacy order; empty ones are left out', () => {
    expect(
      profileFields({ user_name: 'ana', user_email: 'ana@example.test', role_name: 'Analyst', date_of_birth: '' }),
    ).toEqual([
      { label: 'Username', value: 'ana' },
      { label: 'Email', value: 'ana@example.test' },
      { label: 'Role', value: 'Analyst' },
    ]);
    expect(profileFields(null)).toEqual([]);
  });
});

const shortcut = (name: string, dashboard: boolean): MenuShortcut => ({
  name,
  route: `/${name}`,
  icon: undefined,
  parent: null,
  section: 'S',
  sectionIcon: undefined,
  dashboard,
});

describe('quick access', () => {
  it('only shortcuts flagged dashboard, in menu order', () => {
    expect(quickAccess([shortcut('a', true), shortcut('b', false), shortcut('c', true)]).map((s) => s.name)).toEqual([
      'a',
      'c',
    ]);
  });
});

const SIDEBAR: MenuNode[] = [
  { name: 'Home', route: '/', show: true },
  {
    name: 'Sinclair',
    icon: 'fa-camera-alt',
    childrens: [
      { name: 'Footfall', route: '/sinclair/footfall', show: true },
      { name: 'Heat', route: '/sinclair/heat', show: false },
      {
        name: 'Reports',
        show: true,
        childrens: [
          { name: 'Daily sales', route: '/sinclair/daily', show: true },
          { name: 'Hidden', route: '/sinclair/hidden', show: false },
        ],
      },
    ],
  },
  { name: 'Empty', icon: 'fa-cogs', childrens: [{ name: 'Nope', route: '/nope', show: false }] },
];

describe('report directory', () => {
  const dir = reportDirectory(SIDEBAR);

  it('shown links grouped by section; Home and sections with nothing shown are left out', () => {
    expect(dir).toEqual([
      {
        name: 'Sinclair',
        icon: 'fa-camera-alt',
        count: 2,
        groups: [
          { name: null, links: [{ name: 'Footfall', route: '/sinclair/footfall' }] },
          { name: 'Reports', links: [{ name: 'Daily sales', route: '/sinclair/daily' }] },
        ],
      },
    ]);
    expect(reportCount(dir)).toBe(2);
  });

  it('search: by link name (case-insensitive), by group or section name (keeps all its links), or nothing', () => {
    expect(filterDirectory(dir, 'FOOT')[0]?.groups).toEqual([
      { name: null, links: [{ name: 'Footfall', route: '/sinclair/footfall' }] },
    ]);
    expect(reportCount(filterDirectory(dir, 'reports'))).toBe(1);
    expect(reportCount(filterDirectory(dir, 'sinclair'))).toBe(2);
    expect(filterDirectory(dir, 'zzz')).toEqual([]);
    expect(filterDirectory(dir, '   ')).toEqual(dir);
  });
});

describe('clock', () => {
  it('legacy formats: "dddd, DD MMMM YYYY" and 24-hour HH:mm:ss', () => {
    const d = new Date(2026, 11, 28, 9, 5, 7);
    expect(clockDate(d)).toBe('Monday, 28 December 2026');
    expect(clockTime(d)).toBe('09:05:07');
  });
});

describe('day progress', () => {
  it('share of the day gone, rounded down', () => {
    expect(dayProgress(new Date(2026, 11, 28, 0, 0, 0))).toBe(0);
    expect(dayProgress(new Date(2026, 11, 28, 12, 0, 0))).toBe(50);
    expect(dayProgress(new Date(2026, 11, 28, 23, 59, 59))).toBe(99);
  });
});
