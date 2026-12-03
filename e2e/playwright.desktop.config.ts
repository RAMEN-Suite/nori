import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './desktop',
  outputDir: '../test-results/desktop',
  testMatch: '**/*.spec.ts',
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  use: { screenshot: 'only-on-failure', trace: 'retain-on-failure' },
});
