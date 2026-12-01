import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, openNode } from '../support/workspace';

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
});

test('keeps a renamed node after reloading the project', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Letter');

  await editor.getByRole('button', { name: 'Edit node', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Edit node' });

  await dialog.getByRole('textbox', { name: 'Node name', exact: true }).fill('Witness');
  await dialog.getByRole('textbox', { name: 'Description (optional)' }).focus();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'Rename node' })).toHaveText('Witness');

  await page.reload();

  await expect(page.getByRole('button', { name: 'Witness', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Letter', exact: true })).toHaveCount(0);
});

test('can undo and redo a property edit without losing it after reload', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Person');

  await editor.getByRole('textbox', { name: 'New property…', exact: true }).fill('occupation');
  await editor.getByRole('button', { name: 'Create property', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'Property name: occupation', exact: true })).toHaveValue('occupation');

  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Undo change', exact: true }).click();
  const undone: Locator = await openNode(page, 'Person');

  await expect(undone.getByRole('textbox', { name: 'Property name: occupation', exact: true })).toHaveCount(0);

  await undone.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Redo change', exact: true }).click();

  await expect(page.getByRole('button', { name: 'Undo change', exact: true })).toBeEnabled();

  await page.reload();
  const reopened: Locator = await openNode(page, 'Person');

  await expect(reopened.getByRole('textbox', { name: 'Property name: occupation', exact: true })).toHaveValue('occupation');
});

test('edits annotation targets and opens a selected node through its chip', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor.getByRole('button', { name: 'paragraph', exact: true }).click();
  const section: Locator = editor.getByRole('region', { name: /^Annotates\b/ });

  await section.getByRole('button', { name: 'Edit targets', exact: true }).click();
  const picker: Locator = page.getByRole('dialog', { name: 'Edit targets', exact: true });

  await expect(picker.getByRole('button', { name: 'Text', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await picker.getByRole('button', { name: 'Letter', exact: true }).click();

  await expect(section.getByRole('button', { name: 'Letter', exact: true })).toBeVisible();

  await page.keyboard.press('Escape');
  await section.getByRole('button', { name: 'Letter', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'Rename node' })).toHaveText('Letter');
  await expect(editor.getByRole('button', { name: 'Back to Annotation', exact: true })).toBeEnabled();
});

test('opens an annotation vocabulary category without stale dialog inputs', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor
    .getByRole('region', { name: 'Annotation vocabularies', exact: true })
    .getByRole('button', { name: /Text structure/ })
    .click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Annotation vocabularies', exact: true });
  const choices: Locator = dialog.getByRole('list', { name: 'Text structure', exact: true });

  await expect(choices).toBeVisible();
  await expect(choices.getByRole('button').first()).toBeVisible();
});
