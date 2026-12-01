import { type Locator, type Page } from '@playwright/test';

import { expect } from './console-guard';
import { openNode } from './workspace';

const TYPE_NAME_LABEL: RegExp = /^Type name/;

export async function createShelfmark(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Edit data types', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Data type settings', exact: true });

  await dialog.getByRole('button', { name: 'New data type in Correspondence', exact: true }).click();
  await dialog.getByRole('textbox', { name: TYPE_NAME_LABEL }).fill('Shelfmark');
  await dialog.getByRole('textbox', { name: 'Text pattern', exact: true }).fill('^[A-Z]+$');
  await dialog.getByRole('textbox', { name: 'Allowed values', exact: true }).focus();

  await expect(dialog.getByRole('button', { name: 'Shelfmark', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
}

export async function useShelfmark(page: Page): Promise<Locator> {
  const editor: Locator = await openNode(page, 'Person');

  await editor.getByRole('textbox', { name: 'New property…', exact: true }).fill('shelfmark');
  await editor.getByRole('button', { name: 'Create property', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'New property…', exact: true })).toHaveValue('');
  const field: Locator = editor.getByRole('combobox', { name: 'Data type: shelfmark', exact: true });

  await expect(field).toBeVisible();
  await expect(editor).toHaveAttribute('aria-busy', 'false');
  await field.fill('Shelfmark');
  await expect(page.getByRole('option', { name: 'Shelfmark', exact: true })).toBeVisible();
  await field.press('ArrowDown');
  await field.press('Enter');

  await expect(field).toHaveAttribute('aria-expanded', 'false');

  await expect(field).toHaveValue('Shelfmark');
  await expect(editor).toHaveAttribute('aria-busy', 'false');

  return editor;
}
