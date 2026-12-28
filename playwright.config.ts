import { defineConfig, devices } from '@playwright/test';

/** Chrome only by default. ALL_BROWSERS=1 adds Firefox and WebKit, which is the engine of Safari. */
const all = [
  // Without this, Playwright hides the scroll bars, and what they move isn't tested.
  { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } } },
  { name: 'firefox', use: devices['Desktop Firefox'] },
  { name: 'webkit', use: devices['Desktop Safari'] },
];

export default defineConfig({
  testDir: 'tests/browser',
  globalSetup: './tests/postgres.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  projects: process.env.ALL_BROWSERS ? all : all.slice(0, 1),
});
