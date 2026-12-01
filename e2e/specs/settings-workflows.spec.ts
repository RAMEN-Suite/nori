import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createProject } from '../support/workspace';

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
