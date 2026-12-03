import { type App, type BrowserWindow as ElectronWindow, type Shell } from 'electron';

import { type ElectronApplication, type JSHandle, type Page } from '@playwright/test';

import type {} from '../../editor/src/types/electron';
import { configureApp } from '../support/workspace';
import { expect, test } from './fixtures';

test('loads the packaged file build with an isolated renderer', async ({
  desktop,
  page,
}: {
  desktop: ElectronApplication;
  page: Page;
}): Promise<void> => {
  await configureApp(page);
  await page.reload();

  await expect(page).toHaveURL(/^file:/);
  expect(await desktop.evaluate(({ app }: { app: App }): boolean => app.isPackaged)).toBe(true);
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();

  expect(
    await page.evaluate((): { require: string; process: string } => ({
      require: typeof Reflect.get(window, 'require'),
      process: typeof Reflect.get(window, 'process'),
    })),
  ).toEqual({ require: 'undefined', process: 'undefined' });
});

test('delivers the macOS renderer bridge to the native window', async ({
  desktop,
  page,
}: {
  desktop: ElectronApplication;
  page: Page;
}): Promise<void> => {
  test.skip(process.platform !== 'darwin', 'Other platforms use the rendered title-bar controls below.');
  await configureApp(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
  await page.evaluate((): void => {
    if (!window.electron) throw new Error('Missing desktop bridge.');

    window.electron.minimise();
  });

  await expect.poll((): Promise<boolean> => windowState(desktop, 'minimised')).toBe(true);
  await restore(desktop);
  await page.evaluate((): void => window.electron?.maximise());

  await expect.poll((): Promise<boolean> => windowState(desktop, 'maximised')).toBe(true);
  await page.evaluate((): void => window.electron?.maximise());

  await expect.poll((): Promise<boolean> => windowState(desktop, 'maximised')).toBe(false);
});

test('operates the rendered title-bar minimise and maximise controls', async ({
  desktop,
  page,
}: {
  desktop: ElectronApplication;
  page: Page;
}): Promise<void> => {
  test.skip(process.platform === 'darwin', 'macOS uses OS title-bar controls outside the renderer.');
  await configureApp(page);
  await page.reload();
  await page.getByRole('button', { name: 'Minimise', exact: true }).click();
  await expect.poll((): Promise<boolean> => windowState(desktop, 'minimised')).toBe(true);
  await restore(desktop);
  await page.getByRole('button', { name: 'Maximise', exact: true }).click();
  await expect.poll((): Promise<boolean> => windowState(desktop, 'maximised')).toBe(true);
  await page.getByRole('button', { name: 'Maximise', exact: true }).click();
  await expect.poll((): Promise<boolean> => windowState(desktop, 'maximised')).toBe(false);
});

test('sends an external help link to the operating system without replacing the editor', async ({
  desktop,
  page,
}: {
  desktop: ElectronApplication;
  page: Page;
}): Promise<void> => {
  const opened: JSHandle<string[]> = await desktop.evaluateHandle(({ shell }: { shell: Shell }): string[] => {
    const urls: string[] = [];

    shell.openExternal = (url: string): Promise<void> => {
      urls.push(url);

      return Promise.resolve();
    };

    return urls;
  });

  await configureApp(page);
  await page.reload();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Help & support', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Settings', exact: true })
    .getByRole('link', { name: 'RAMEN Schema', exact: true })
    .click();

  await expect.poll((): Promise<string[]> => opened.jsonValue()).toEqual(['https://ramen-schema.org/']);
  await expect(page).toHaveURL(/^file:/);
  expect(desktop.windows()).toHaveLength(1);
});

async function windowState(desktop: ElectronApplication, state: 'minimised' | 'maximised'): Promise<boolean> {
  return desktop.evaluate(
    ({ BrowserWindow }: { BrowserWindow: typeof ElectronWindow }, state: 'minimised' | 'maximised'): boolean => {
      const window: Pick<ElectronWindow, 'isMinimized' | 'isMaximized'> | undefined = BrowserWindow.getAllWindows()[0];

      return state === 'minimised' ? !!window?.isMinimized() : !!window?.isMaximized();
    },
    state,
  );
}

async function restore(desktop: ElectronApplication): Promise<void> {
  await desktop.evaluate(({ BrowserWindow }: { BrowserWindow: typeof ElectronWindow }): void => {
    const window: Pick<ElectronWindow, 'restore' | 'show'> | undefined = BrowserWindow.getAllWindows()[0];

    window?.restore();
    window?.show();
  });
}
