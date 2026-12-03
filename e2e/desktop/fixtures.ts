import { type App } from 'electron';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { _electron, type ElectronApplication, type Page } from '@playwright/test';

import { expect, test as guarded, type AppTarget } from '../support/console-guard';

interface DesktopFixtures {
  desktop: ElectronApplication;
}

/** Tests an actual packaged application with isolated user storage and the shared console guard. */
export const test: ReturnType<typeof guarded.extend<DesktopFixtures>> = guarded.extend<DesktopFixtures>({
  desktop: async (
    { appTarget }: { appTarget: AppTarget },
    use: (desktop: ElectronApplication) => Promise<void>,
  ): Promise<void> => {
    if (appTarget !== 'production') throw new Error('Desktop smoke tests require the packaged build.');

    const userData: string = await mkdtemp(join(tmpdir(), 'nori-desktop-'));
    const folder: string = resolve('out', `Nori-${process.platform}-${process.arch}`);
    const executablePath: string =
      process.env['NORI_TEST_EXECUTABLE'] ??
      (process.platform === 'darwin'
        ? join(folder, 'Nori.app', 'Contents', 'MacOS', 'Nori')
        : join(folder, process.platform === 'win32' ? 'Nori.exe' : 'Nori'));
    const desktop: ElectronApplication = await _electron.launch({ executablePath, args: [`--user-data-dir=${userData}`] });

    try {
      const actualStorage: string = await desktop.evaluate(({ app }: { app: App }): string => app.getPath('userData'));

      expect(await realpath(actualStorage)).toBe(await realpath(userData));
      await use(desktop);
    } finally {
      await desktop.close();
      await rm(userData, { recursive: true, force: true });
    }
  },
  page: async ({ desktop }: { desktop: ElectronApplication }, use: (page: Page) => Promise<void>): Promise<void> => {
    await use(await desktop.firstWindow());
  },
});

export { expect };
