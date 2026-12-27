// Accessibility gate (P1-UI-15, in jsdom): every story renders and has no serious or critical axe
// violation. Colour contrast needs real layout, so it is covered by tests/ui/tokens instead.
import axe from 'axe-core';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { composeStories, setProjectAnnotations } from '@storybook/vue3-vite';
import type { Meta } from '@storybook/vue3-vite';
import preview from '../../.storybook/preview';

setProjectAnnotations(preview);
enableAutoUnmount(afterEach);

type StoryModule = Record<string, unknown> & { default: Meta };
const modules = import.meta.glob<StoryModule>('../../src/**/*.stories.ts', { eager: true });

const stories = Object.entries(modules).flatMap(([file, mod]) =>
  Object.entries(composeStories(mod)).map(([name, story]) => ({
    id: `${file.split('/').pop() ?? file} › ${name}`,
    story,
  })),
);

describe('stories: axe (WCAG 2.2 A/AA)', () => {
  it('found the stories', () => {
    expect(stories.length).toBeGreaterThan(15);
  });

  it.each(stories)('$id', async ({ story }) => {
    mount(story, { attachTo: document.body });
    await flushPromises();
    const result = await axe.run(document.body, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      rules: { 'color-contrast': { enabled: false } },
    });
    const serious = result.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    expect(serious).toEqual([]);
  });
});
