import generated from '../menu-definition.generated.json';
import type { MenuNode } from './menu';

/** The legacy menu, generated from frontend/src/constant/menus.js (see the JSON's $notice). */
export const MENU_DEFINITION: readonly MenuNode[] = generated.items;
