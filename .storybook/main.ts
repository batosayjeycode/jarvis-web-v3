// Storybook (P1-UI-15): primitives with all their states. Its output (storybook-static/) is a
// separate build and never part of the app's dist/.
import type { StorybookConfig } from '@storybook/vue3-vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.ts'],
  addons: ['@storybook/addon-a11y'],
  framework: { name: '@storybook/vue3-vite', options: {} },
  core: { disableTelemetry: true },
};

export default config;
