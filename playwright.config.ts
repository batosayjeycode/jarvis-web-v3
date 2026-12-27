// Real-browser checks of the UI primitives against Storybook (roadmap P1-UI-15): axe with colour
// contrast (jsdom cannot compute it) on every story, opened overlays, and a keyboard walk.
// Runs locally with `npm run test:browser`; not part of `npm run ci` until CI has a browser.
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.STORYBOOK_PORT ?? 6017);

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 740 } } },
  ],
  webServer: {
    command: `npx storybook dev -p ${PORT} --host 127.0.0.1 --no-open --ci`,
    url: `http://127.0.0.1:${PORT}/index.json`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
