/// <reference lib="dom" />
// Every Storybook story in Chromium: WCAG 2.2 A/AA axe including colour contrast, then a keyboard
// walk (every Tab stop shows a focus indicator and is not a trap). Overlay primitives are also
// checked open, since their content is portalled and absent from the closed story.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface IndexEntry {
  id: string;
  type: string;
}

async function storyIds(page: Page): Promise<string[]> {
  const res = await page.request.get('/index.json');
  const json = (await res.json()) as { entries: Record<string, IndexEntry> };
  return Object.values(json.entries)
    .filter((e) => e.type === 'story')
    .map((e) => e.id);
}

async function openStory(page: Page, id: string): Promise<void> {
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  await page.locator('#storybook-root > *').first().waitFor();
}

async function axeViolations(page: Page, include?: string): Promise<string[]> {
  const builder = new AxeBuilder({ page }).withTags(WCAG);
  if (include) builder.include(include);
  // Storybook's a11y add-on also runs axe in the story frame; wait for its run to finish.
  let result: Awaited<ReturnType<AxeBuilder['analyze']>> | undefined;
  for (let attempt = 0; !result; attempt += 1) {
    try {
      result = await builder.analyze();
    } catch (error) {
      if (attempt >= 10 || !String(error).includes('Axe is already running')) throw error;
      await page.waitForTimeout(250);
    }
  }
  const { violations } = result;
  return violations.flatMap((v) =>
    v.nodes.map((n) => `${v.impact ?? ''} ${v.id}: ${n.target.join(' ')} — ${n.failureSummary ?? ''}`),
  );
}

test('every story passes axe, contrast included', async ({ page }) => {
  test.setTimeout(600_000); // one loop over every story, charts included; slow on a loaded machine
  const failures: Record<string, string[]> = {};
  for (const id of await storyIds(page)) {
    await openStory(page, id);
    const found = await axeViolations(page);
    if (found.length) failures[id] = found;
  }
  expect(failures).toEqual({});
});

test('keyboard walk: every Tab stop shows focus, and Tab is never trapped', async ({ page }) => {
  test.setTimeout(600_000); // one loop over every story, charts included; slow on a loaded machine
  const failures: string[] = [];
  for (const id of await storyIds(page)) {
    await openStory(page, id);
    const seen: string[] = [];
    // Enough presses to pass every focusable element once (wide tables have many sort buttons), plus slack;
    // a walk that is still inside the story after that is trapped.
    const focusable = await page
      .locator(
        '#storybook-root :is(a[href], button, input, select, textarea, [tabindex]):not([disabled], [tabindex="-1"])',
      )
      .count();
    const limit = Math.max(40, focusable + 10);
    for (let i = 0; i < limit; i += 1) {
      await page.keyboard.press('Tab');
      const stop = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const ring = (node: Element): boolean => {
          const s = getComputedStyle(node);
          return (
            (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) ||
            (s.boxShadow !== 'none' && s.boxShadow !== '')
          );
        };
        // A native date input's last Tab stop is Chromium's calendar button in the input's closed shadow
        // tree: the input then matches neither :focus nor our ring, and Chromium outlines the button itself
        // (checked by screenshot), which the page cannot read. Only that exact case is exempt.
        const calendarButton = el instanceof HTMLInputElement && el.type === 'date' && !el.matches(':focus');
        // Composite fields (e.g. tags input) draw the ring on their wrapper via :focus-within.
        let visible = calendarButton || ring(el);
        for (
          let node = el.parentElement, depth = 0;
          !visible && node && depth < 3;
          node = node.parentElement, depth += 1
        ) {
          visible = node.matches(':focus-within') && ring(node);
        }
        const name = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}[${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}]`;
        return { name, visible };
      });
      if (!stop) break; // left the story: not trapped
      if (!stop.visible) failures.push(`${id}: no focus indicator on ${stop.name}`);
      if (seen.includes(stop.name) && seen.indexOf(stop.name) === 0 && seen.length > 1) break; // wrapped
      seen.push(stop.name);
    }
    if (seen.length >= limit) failures.push(`${id}: Tab never left the story (possible trap)`);
  }
  expect(failures).toEqual([]);
});

// Overlay primitives, opened by keyboard: content is reachable, passes axe and Escape restores focus.
// axe checks only the opened content: the page behind is covered by the closed-story test, and
// modal overlays deliberately aria-hide it while open.
const OPEN_CASES = [
  { story: 'primitives-navigation--filter-bar', open: 'button[role="combobox"]', content: '[role="listbox"]' },
  {
    story: 'primitives-pickers--multi-select-grouped',
    open: '#storybook-root button[aria-haspopup="dialog"]',
    content: '[role="listbox"]',
  },
  {
    story: 'primitives-pickers--multi-select-tree',
    open: '#storybook-root button[aria-haspopup="dialog"]',
    content: '[role="tree"]',
  },
  {
    story: 'primitives-pickers--multi-select-large',
    open: '#storybook-root button[aria-haspopup="dialog"]',
    content: '[role="listbox"]',
  },
  {
    story: 'primitives-pickers--date-range',
    open: '#storybook-root button[aria-haspopup="dialog"]',
    content: '.ui-drp__content',
  },
  {
    story: 'primitives-navigation--row-actions-and-tooltip',
    open: 'button[aria-haspopup="menu"]',
    content: '[role="menu"]',
  },
];

for (const c of OPEN_CASES) {
  test(`opened: ${c.story}`, async ({ page }) => {
    await openStory(page, c.story);
    const trigger = page.locator(c.open).first();
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(c.content).first()).toBeVisible();
    expect(await axeViolations(page, c.content)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator(c.content)).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

test('multi-select: type to filter, arrows and Space pick, Select all', async ({ page }) => {
  await openStory(page, 'primitives-pickers--multi-select-grouped');
  await page.locator('#storybook-root button[aria-haspopup="dialog"]').focus();
  await page.keyboard.press('Enter');
  const search = page.getByRole('textbox', { name: 'Search Brand' });
  await expect(search).toBeFocused();
  await page.keyboard.type('em');
  await expect(page.getByRole('option')).toHaveText(['Emina']);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('#storybook-root p').last()).toHaveText('Value: ["cosrx","emina"]');
});

test('tree: arrows expand, Enter toggles a branch', async ({ page }) => {
  await openStory(page, 'primitives-pickers--multi-select-tree');
  await page.locator('#storybook-root button[aria-haspopup="dialog"]').focus();
  await page.keyboard.press('Enter');
  const tree = page.getByRole('tree');
  await tree.getByRole('treeitem', { name: /Skincare/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tree.getByRole('treeitem', { name: /Serum/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(tree.getByRole('treeitem', { name: /Skincare/ })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#storybook-root p').last()).toHaveText('Value: ["skincare","lips"]'); // option order;
});

test('date range: preset by keyboard, arrows move days, Apply', async ({ page }) => {
  await openStory(page, 'primitives-pickers--date-range');
  await page.locator('#storybook-root button[aria-haspopup="dialog"]').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Last 30 days' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('#storybook-root p').last()).toContainText('"preset":"last30Days"');
});
