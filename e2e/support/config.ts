import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';
import { webBaseHref } from '../../tools/web-base.mts';
import { type AppTarget } from './console-guard';

const isCi: boolean = Boolean(process.env['CI']);
const viewport: { width: number; height: number } = { width: 1440, height: 1000 };

interface Server {
  readonly command: string;
  readonly port: number;
  readonly path: string;
  readonly timeout: number;
  /** Reuse a server that is already running on the port; never for the Pages build, which must be fresh. */
  readonly reuse: boolean;
}

const servers: Readonly<Record<AppTarget, Server>> = {
  // The GitHub Pages build under its real base path, served like Pages. Building takes a while.
  production: { command: 'npm run serve:e2e', port: 4201, path: webBaseHref(), timeout: 300_000, reuse: false },
  // The development server shows Angular's dev-mode diagnostics, such as emits on destroyed outputs.
  development: {
    command: 'npm run start:editor -- --host=127.0.0.1 --port=4202 --prebundle=false',
    port: 4202,
    path: '/',
    timeout: 120_000,
    reuse: !isCi,
  },
};

/** Shared Playwright settings for both targets; only the server and `appTarget` differ. */
export function createConfig(target: AppTarget): PlaywrightTestConfig<{ appTarget: AppTarget }> {
  const server: Server = servers[target];
  const baseURL: string = `http://127.0.0.1:${String(server.port)}${server.path}`;
  return defineConfig<{ appTarget: AppTarget }>({
    // Relative paths resolve from the loaded config file in e2e/, not from this module.
    testDir: './specs',
    failOnFlakyTests: isCi,
    forbidOnly: isCi,
    retries: isCi ? 2 : 0,
    workers: 1,
    reporter: [['list'], ['html', { outputFolder: '../playwright-report', open: 'never' }]],
    use: {
      appTarget: target,
      baseURL,
      viewport,
      reducedMotion: 'reduce',
      screenshot: 'only-on-failure',
      trace: 'on-first-retry',
    },
    projects: [
      { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport } },
      { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport } },
      { name: 'webkit', use: { ...devices['Desktop Safari'], viewport } },
    ],
    webServer: { command: server.command, url: baseURL, reuseExistingServer: server.reuse, timeout: server.timeout },
  });
}
