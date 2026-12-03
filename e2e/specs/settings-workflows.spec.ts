import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, createProject } from '../support/workspace';

test('keeps the selected language and theme after reload', async ({ page }: { page: Page }): Promise<void> => {
  await createProject(page, 'Settings edition');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Settings', exact: true });

  await dialog.getByRole('radio', { name: 'Catppuccin Mocha', exact: true }).check();
  await dialog.getByRole('combobox', { name: 'Language', exact: true }).click();
  await page.getByRole('option', { name: 'Deutsch', exact: true }).click();

  await expect(page.getByRole('dialog', { name: 'Einstellungen', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  const restored: Locator = page.getByRole('dialog', { name: 'Einstellungen', exact: true });

  await expect(restored.getByRole('radio', { name: 'Catppuccin Mocha', exact: true })).toBeChecked();
  await expect(restored.getByRole('combobox', { name: 'Sprache', exact: true })).toContainText('Deutsch');
});

test('traps keyboard focus in settings and returns it to the opener after Escape', async ({
  page,
  browserName,
}: {
  page: Page;
  browserName: string;
}): Promise<void> => {
  await createProject(page, 'Keyboard settings');
  const opener: Locator = page.getByRole('button', { name: 'Settings', exact: true });

  await opener.focus();
  await expect(opener).toBeFocused();
  await opener.press('Enter');
  const dialog: Locator = page.getByRole('dialog', { name: 'Settings', exact: true });

  await dialog.getByRole('tab', { name: 'Shortcuts', exact: true }).click();
  // WebKit's default keyboard navigation skips buttons; its final tab stop is the last shortcut input.
  const lastControl: Locator =
    browserName === 'webkit'
      ? dialog.getByRole('textbox', { name: 'Settings', exact: true })
      : dialog.getByRole('button', { name: 'Restore default shortcuts', exact: true });

  await expect(lastControl).toBeVisible();
  await dialog.getByRole('button', { name: 'Close', exact: true }).focus();
  await page.keyboard.press('Shift+Tab');

  await expect(lastControl).toBeFocused();
  // Leave shortcut recording before testing dialog dismissal.
  await dialog.getByRole('button', { name: 'Close', exact: true }).focus();
  await page.keyboard.press('Escape');

  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('persists a reassigned shortcut and releases its former key', async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
  const region: Locator = page.getByRole('region', { name: 'Base nodes', exact: true });

  await expect(region).toBeVisible();
  await page.keyboard.press('b');
  await expect(region).toBeHidden();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Settings', exact: true });

  await dialog.getByRole('tab', { name: 'Shortcuts', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Base nodes', exact: true }).press('Shift+Q');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('dialog', { includeHidden: true })).toHaveCount(0);
  await expect(region).toBeHidden();
  await page.keyboard.press('b');

  await expect(region).toBeHidden();
  await page.keyboard.press('Shift+Q');

  await expect(region).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
  await expect(region).toBeVisible();

  await page.keyboard.press('b');

  await expect(region).toBeVisible();
  await page.keyboard.press('Shift+Q');

  await expect(region).toBeHidden();
});
