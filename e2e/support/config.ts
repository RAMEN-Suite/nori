import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

import { webBaseHref } from '../../tools/web-base.mts';
import { type AppTarget } from './console-guard';

const SMOKE_TAG: RegExp = /@smoke/;

const isCi: boolean = Boolean(process.env['CI']);
const viewport: { width: number; height: number } = { width: 1440, height: 1000 };

interface Server {
  readonly command: string;
  readonly port: number;
  readonly path: string;
  readonly timeout: number;
  readonly reuse: boolean;
}

const servers: Readonly<Record<AppTarget, Server>> = {
  production: { command: 'npm run serve:e2e', port: 4201, path: webBaseHref(), timeout: 300_000, reuse: false },
  development: {
    command: 'npm run start:editor -- --host=127.0.0.1 --port=4202 --prebundle=false',
    port: 4202,
    path: '/',
    timeout: 120_000,
    reuse: !isCi,
  },
};

export function createConfig(target: AppTarget, scope: 'all' | 'ci' = 'all'): PlaywrightTestConfig<{ appTarget: AppTarget }> {
  const server: Server = servers[target];
  const baseURL: string = `http://127.0.0.1:${String(server.port)}${server.path}`;

  return defineConfig<{ appTarget: AppTarget }>({
    // Relative paths resolve from the loaded config file in e2e/, not from this module.
    testDir: './specs',
    outputDir: `../test-results/${target}`,
    failOnFlakyTests: isCi,
    forbidOnly: isCi,
    retries: isCi ? 1 : 0,
    workers: 1,
    maxFailures: isCi ? 3 : 0,
    globalTimeout: isCi ? 480_000 : undefined,
    reporter: [['list'], ['html', { outputFolder: `../playwright-report/${target}`, open: 'never' }]],
    use: {
      appTarget: target,
      baseURL,
      viewport,
      reducedMotion: 'reduce',
      screenshot: 'only-on-failure',
      trace: isCi ? 'on-first-retry' : 'retain-on-failure',
    },
    projects: [
      { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport } },
      { name: 'firefox', grep: scope === 'ci' ? SMOKE_TAG : undefined, use: { ...devices['Desktop Firefox'], viewport } },
      { name: 'webkit', grep: scope === 'ci' ? SMOKE_TAG : undefined, use: { ...devices['Desktop Safari'], viewport } },
    ],
    webServer: { command: server.command, url: baseURL, reuseExistingServer: server.reuse, timeout: server.timeout },
  });
}
