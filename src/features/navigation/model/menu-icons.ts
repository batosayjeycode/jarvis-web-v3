// Legacy menu icons are Font Awesome Pro class names (frontend/src/constant/menus.js), a commercial set v3 does
// not ship. Each maps to a drawn stand-in from ui/primitives/icons.ts; an unknown name gets a neutral icon.
import type { IconName } from '@/ui/primitives';

const MENU_ICONS: Readonly<Record<string, IconName>> = {
  'fa-home': 'home',
  'fa-list-alt': 'list-box',
  'fa-person-sign': 'person-sign',
  'fa-business-time': 'briefcase',
  'fa-spider-web': 'web',
  'fa-camera-alt': 'camera',
  'fa-inventory': 'boxes',
  'fa-shopping-cart': 'cart',
  'fa-cogs': 'cogs',
};

export const FALLBACK_MENU_ICON: IconName = 'list-box';

export const menuIcon = (legacy: string | undefined): IconName => (legacy && MENU_ICONS[legacy]) || FALLBACK_MENU_ICON;
