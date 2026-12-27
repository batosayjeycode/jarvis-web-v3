// Theme guarantees (roadmap P1-TOK-01/03): tokens compile, contrast holds, no hard-coded colours or
// fonts outside ui/tokens, no never-use font families anywhere.
import fs from 'node:fs';
import path from 'node:path';
import { compile } from 'sass';
import { applyTheme, DEFAULT_THEME, isThemeName } from '@/ui/tokens/themes';

const root = path.resolve(__dirname, '../../..');
const src = path.join(root, 'src');
const css = compile(path.join(src, 'ui/tokens/themes/index.scss'), { loadPaths: [src] }).css;

/** CSS custom properties of every top-level `:root, [data-theme='default']` block (media queries excluded). */
const tokens = (() => {
  const topLevel = css.replace(/@media[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '');
  const blocks = [...topLevel.matchAll(/:root,\s*\[data-theme=["']?default["']?\]\s*\{([^}]*)\}/g)].map(
    (m) => m[1] ?? '',
  );
  return Object.fromEntries(
    blocks.flatMap((b) => [...b.matchAll(/(--jv-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]?.trim()])),
  );
})();

const channel = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) throw new Error(`not a 6-digit hex colour: ${hex}`);
  const [r = 0, g = 0, b = 0] = (m[1].match(/../g) ?? []).map((x) => channel(parseInt(x, 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const token = (name: string): string => {
  const v = tokens[`--jv-${name}`];
  if (!v) throw new Error(`missing token --jv-${name}`);
  return v;
};

describe('theme compiles to runtime tokens', () => {
  it('emits the default theme under :root and [data-theme="default"]', () => {
    expect(Object.keys(tokens).length).toBeGreaterThan(60);
    expect(css).toContain('.jv-button');
  });

  it('applyTheme sets <html data-theme>', () => {
    applyTheme();
    expect(document.documentElement.dataset['theme']).toBe(DEFAULT_THEME);
    expect(isThemeName('default')).toBe(true);
    expect(isThemeName('neon')).toBe(false);
  });
});

// [foreground, background, minimum]: WCAG AA text 4.5:1, UI/focus 3:1.
const PAIRS: [string, string, number][] = [
  ['color-text-primary', 'color-bg-app', 4.5],
  ['color-text-primary', 'color-bg-surface', 4.5],
  ['color-text-primary', 'color-highlight', 4.5],
  ['color-text-strong', 'color-bg-surface', 4.5],
  ['color-text-control', 'color-bg-surface', 4.5],
  ['color-text-muted', 'color-bg-surface', 4.5],
  ['color-text-muted', 'color-bg-app', 4.5],
  ['color-text-muted', 'color-bg-page-bar', 4.5],
  ['color-text-muted', 'color-bg-subtle', 4.5],
  ['color-text-link', 'color-bg-surface', 4.5],
  ['color-text-link', 'color-bg-app', 4.5],
  ['color-nav-text', 'color-nav-bg', 4.5],
  ['color-nav-text-active', 'color-nav-bg-hover', 4.5],
  ['color-crumb', 'color-bg-page-bar', 4.5],
  ['color-crumb-current', 'color-bg-page-bar', 4.5],
  ['color-tab-inactive', 'color-bg-surface', 4.5],
  ['color-text-inverse', 'color-action-primary', 4.5],
  ['color-text-inverse', 'color-action-primary-hover', 4.5],
  ['color-text-inverse', 'color-action-info', 4.5],
  ['color-text-inverse', 'color-action-hover', 4.5],
  ['color-text-inverse', 'color-status-danger', 4.5],
  ['color-on-fill-dark', 'color-status-success', 4.5],
  ['color-on-fill-dark', 'color-status-warning', 4.5],
  ['color-text-inverse', 'color-toast-bg', 4.5],
  ['color-text-strong', 'color-bg-row-hover', 4.5],
  ['color-text-danger', 'color-bg-danger-subtle', 4.5],
  ['color-text-danger', 'color-bg-surface', 4.5],
  ['color-text-danger', 'color-bg-app', 4.5],
  ['color-text-success', 'color-bg-surface', 4.5],
  ['color-text-success', 'color-bg-app', 4.5],
  ['color-text-warning', 'color-bg-surface', 4.5],
  ['color-text-warning', 'color-bg-app', 4.5],
  ['color-text-info', 'color-bg-surface', 4.5],
  ['color-text-info', 'color-bg-app', 4.5],
  ...['up-1', 'up-2', 'up-3', 'up-4', 'down-1', 'down-2', 'down-3', 'down-4'].map((t): [string, string, number] => [
    `color-heat-${t}-fg`,
    `color-heat-${t}-bg`,
    4.5,
  ]),
  ['color-focus-ring', 'color-bg-surface', 3],
  ['color-focus-ring', 'color-bg-app', 3],
];

describe('chart tokens (ADR-005)', () => {
  // The order is validated as a whole (colour-blind adjacent pairs); changing one slot means re-running the
  // dataviz palette validator, not just editing a hex.
  const VALIDATED = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

  it('emits the eight categorical slots in the validated order, plus grid and axis', () => {
    expect(VALIDATED.map((_, i) => token(`chart-${String(i + 1)}`))).toEqual(VALIDATED);
    expect(tokens['--jv-chart-9']).toBeUndefined();
    expect(token('chart-grid')).toBe('#e7e7e7');
    expect(token('chart-axis')).toBe('#c2c2c2');
  });

  it('slots under 3:1 on the surface are exactly the ones the relief rule covers (2–5)', () => {
    const low = VALIDATED.filter((c) => contrast(c, token('color-bg-surface')) < 3);
    expect(low).toEqual(VALIDATED.slice(1, 5));
  });
});

describe('contrast (WCAG AA)', () => {
  it.each(PAIRS)('%s on %s ≥ %s', (fg, bg, min) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });

  it('known exception, kept from legacy pending design: input border is below 3:1', () => {
    // Recorded in src/ui/tokens/README.md. Fails WCAG 1.4.11 (non-text contrast); change the token
    // and flip this test when design approves a darker border.
    expect(contrast(token('color-border'), token('color-bg-surface'))).toBeLessThan(3);
  });
});

function filesUnder(dir: string, exts: string[]): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    // storybook-static holds Storybook's own UI font, tracked in docs/adr/ADR-004 (not part of the app).
    if (e.isDirectory()) {
      return ['node_modules', 'dist', 'coverage', '.git', 'storybook-static'].includes(e.name)
        ? []
        : filesUnder(p, exts);
    }
    return exts.some((x) => e.name.endsWith(x)) ? [p] : [];
  });
}
const sources = filesUnder(src, ['.vue', '.ts', '.scss', '.css']);
const outsideTokens = sources.filter((f) => !f.startsWith(path.join(src, 'ui/tokens')));

describe('style discipline', () => {
  it('no hard-coded colours outside ui/tokens', () => {
    const offenders = outsideTokens.flatMap((f) =>
      [...fs.readFileSync(f, 'utf8').matchAll(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi)]
        .filter((m) => !/^#(main|jv-)/.test(m[0]))
        .map((m) => `${path.relative(root, f)}: ${m[0]}`),
    );
    expect(offenders).toEqual([]);
  });

  it('no font-family declarations outside ui/tokens', () => {
    const offenders = outsideTokens.filter((f) => /font-family\s*:/.test(fs.readFileSync(f, 'utf8')));
    expect(offenders.map((f) => path.relative(root, f))).toEqual([]);
  });

  it('no never-use font families anywhere (Sociolla font policy)', () => {
    const banned =
      /circular std|brandon (grotesque|text)|blockletter|isidora|bentonsans|millerbanner|\bpiek\b|avenir|proxima nova|gotham|futura|gill sans|\barial\b|helvetica/i;
    const files = [...sources, path.join(root, 'index.html')];
    expect(files.filter((f) => banned.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(root, f))).toEqual([]);
  });

  it('no font files are bundled (nothing embedded until ADR-008)', () => {
    const fonts = filesUnder(root, ['.woff', '.woff2', '.ttf', '.otf', '.eot']);
    expect(fonts).toEqual([]);
  });
});
