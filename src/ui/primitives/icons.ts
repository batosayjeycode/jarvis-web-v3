// Interim icon set, drawn for this app on a 24-unit grid (stroke 2, round caps). Not taken from any
// published set: the licensed set is chosen by ADR-008, and swapping it only changes this file.
// Each value is one or more SVG path `d` strings.
export const ICONS = {
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  'chevron-right': ['M9 6l6 6-6 6'],
  'chevron-left': ['M15 6l-6 6 6 6'],
  'chevron-down': ['M6 9l6 6 6-6'],
  'chevron-up': ['M6 15l6-6 6 6'],
  'arrow-up': ['M12 19V5', 'M6 11l6-6 6 6'],
  'arrow-down': ['M12 5v14', 'M6 13l6 6 6-6'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  search: ['M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13z', 'M15.5 15.5L20 20'],
  user: ['M12 12a4 4 0 100-8 4 4 0 000 8z', 'M4 20a8 8 0 0116 0'],
  logout: ['M15 4h4v16h-4', 'M10 8l-4 4 4 4', 'M6 12h10'],
  pin: ['M9 4h6l-1 6 3 3H7l3-3z', 'M12 13v7'],
  info: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 11v5', 'M12 8h.01'],
  'alert-circle': ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 7v6', 'M12 16h.01'],
  'alert-triangle': ['M12 4l9 16H3z', 'M12 10v4', 'M12 17h.01'],
  'check-circle': ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M8 12.5l3 3 5-6'],
  'x-circle': ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M9 9l6 6', 'M15 9l-6 6'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z', 'M12 15a3 3 0 100-6 3 3 0 000 6z'],
  'eye-off': [
    'M4 4l16 16',
    'M10 5.2A10 10 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3 3.9',
    'M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 004.4-1',
  ],
  refresh: ['M20 11a8 8 0 10-2.3 5.7', 'M20 5v6h-6'],
  download: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'],
  calendar: ['M5 6h14v14H5z', 'M5 10h14', 'M9 3v4', 'M15 3v4'],
  filter: ['M4 5h16l-6 8v6l-4-2v-4z'],
  trash: ['M5 7h14', 'M10 7V4h4v3', 'M7 7l1 13h8l1-13'],
  edit: ['M4 20h4L19 9l-4-4L4 16z', 'M13 7l4 4'],
  more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
} as const satisfies Record<string, readonly string[]>;

export type IconName = keyof typeof ICONS;
export const isIconName = (value: string): value is IconName => Object.hasOwn(ICONS, value);
