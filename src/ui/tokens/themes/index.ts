// The only TypeScript entry point of the theme: loads the compiled stylesheet once (main.ts imports
// this module) and switches themes by setting <html data-theme>.
import './index.scss';

export const THEMES = ['default'] as const;
export type ThemeName = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeName = 'default';

export function applyTheme(theme: ThemeName = DEFAULT_THEME, root: HTMLElement = document.documentElement): void {
  root.dataset['theme'] = theme;
}

export const isThemeName = (value: unknown): value is ThemeName =>
  typeof value === 'string' && (THEMES as readonly string[]).includes(value);
