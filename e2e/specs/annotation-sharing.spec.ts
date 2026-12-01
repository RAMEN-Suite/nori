import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, openNode } from '../support/workspace';

async function reviewSharedDate(page: Page, editor: Locator): Promise<Locator> {
  await editor.getByRole('textbox', { name: 'New property…', exact: true }).fill('date');
  await editor.getByRole('textbox', { name: 'New property…', exact: true }).press('Enter');

  await expect(editor.getByRole('alert')).toContainText('date is already defined in 2 annotation types');
  await editor.getByRole('button', { name: 'Review affected properties', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Share annotation property', exact: true });

  await dialog.getByRole('button', { name: '2 properties will be replaced', exact: true }).click();

  await expect(dialog.getByRole('complementary', { name: 'Property replacements', exact: true })).toContainText('sent');
  await expect(dialog.getByRole('complementary', { name: 'Property replacements', exact: true })).toContainText('received');

  return dialog;
}

async function expectSeparateDates(editor: Locator): Promise<void> {
  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();

  for (const shape of ['sent', 'received']) {
    await editor.getByRole('button', { name: shape, exact: true }).click();

    await expect(editor.getByRole('textbox', { name: 'Property name', exact: true })).toHaveValue('date');
    await expect(editor.getByRole('combobox', { name: 'Data type', exact: true }).first()).toHaveValue('Date');
  }
}

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
});

test('keeps the property draft and separate annotation definitions when sharing is cancelled', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await reviewSharedDate(page, editor);

  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'New property…', exact: true })).toHaveValue('date');
  await expect(editor.getByRole('textbox', { name: 'Property name: date', exact: true })).toHaveCount(0);
  await editor.getByRole('textbox', { name: 'New property…', exact: true }).fill('');

  await expectSeparateDates(editor);
});

test('shares a property across annotation types and restores their definitions in one undo step', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await reviewSharedDate(page, editor);

  await dialog.getByRole('button', { name: 'Share property', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'Property name: date', exact: true })).toHaveValue('date');
  await expect(editor).toHaveAttribute('aria-busy', 'false');
  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();

  for (const shape of ['sent', 'received']) {
    await editor.getByRole('button', { name: shape, exact: true }).click();

    await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).toHaveValue(shape);
    await expect(editor.getByRole('textbox', { name: 'Property name', exact: true })).toHaveCount(0);
  }

  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Undo change', exact: true }).click();
  const undone: Locator = await openNode(page, 'Annotation');

  await expect(undone.getByRole('textbox', { name: 'Property name: date', exact: true })).toHaveCount(0);
  await page.reload();
  const restored: Locator = await openNode(page, 'Annotation');

  await expect(restored.getByRole('textbox', { name: 'Property name: date', exact: true })).toHaveCount(0);
  await expectSeparateDates(restored);
});
