import type { Preview } from '@storybook/vue3-vite';
import { applyTheme } from '../src/ui/tokens/themes';

applyTheme();

const preview: Preview = {
  parameters: {
    layout: 'padded',
    // The a11y panel fails a story on violations (CI runs the same axe rules in Vitest).
    a11y: { test: 'error' },
  },
};

export default preview;
