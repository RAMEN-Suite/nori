import { defineConfig, devices } from '@playwright/test';

const isCi: boolean = Boolean(process.env['CI']);

export default defineConfig({
  testDir: './specs',
  failOnFlakyTests: isCi,
  forbidOnly: isCi,
  retries: isCi ? 2 : 0,
  workers: 1,
  reporter: [['list'], ['html', { outputFolder: '../playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4201',
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 1000 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: {
    command: 'npm run start:editor -- --host=127.0.0.1 --port=4201 --prebundle=false',
    url: 'http://127.0.0.1:4201',
    reuseExistingServer: !isCi,
    timeout: 120_000,
  },
});
