import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createShelfmark, useShelfmark } from '../support/data-types';
import { createExample, expectSaved, openNode } from '../support/workspace';

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
  await createShelfmark(page);
});

test('keeps a custom data type, its pattern and its property usage after reload', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await useShelfmark(page);

  await expectSaved(page);
  await page.reload();
  const editor: Locator = await openNode(page, 'Person');

  await expect(editor.getByRole('combobox', { name: 'Data type: shelfmark', exact: true })).toHaveValue('Shelfmark');
  await editor
    .getByRole('list', { name: 'Properties', exact: true })
    .getByRole('button', { name: 'Edit data types', exact: true })
    .click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Data type settings', exact: true });

  await expect(dialog.getByRole('button', { name: 'Shelfmark', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('textbox', { name: 'Text pattern', exact: true })).toHaveValue('^[A-Z]+$');
});

test('reviews a used data type, keeps it on cancel and undoes its replacement', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await useShelfmark(page);

  await editor
    .getByRole('list', { name: 'Properties', exact: true })
    .getByRole('button', { name: 'Edit data types', exact: true })
    .click();
  const types: Locator = page.getByRole('dialog', { name: 'Data type settings', exact: true });

  await types.getByRole('button', { name: 'Remove Shelfmark', exact: true }).click();
  const review: Locator = page.getByRole('dialog', { name: 'Remove data type', exact: true });

  await review.getByRole('button', { name: '1 property will change type', exact: true }).click();

  await expect(review.getByRole('button', { name: 'Open shelfmark on Person', exact: true })).toBeVisible();
  await review.getByRole('button', { name: 'Cancel', exact: true }).click();

  await expect(types.getByRole('button', { name: 'Shelfmark', exact: true })).toBeVisible();
  await types.getByRole('button', { name: 'Remove Shelfmark', exact: true }).click();
  await review.getByRole('button', { name: 'Remove data type', exact: true }).click();

  await expect(review).not.toBeVisible();
  await expect(types.getByRole('button', { name: 'Shelfmark', exact: true })).toHaveCount(0);
  await types.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(types).not.toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor.getByRole('combobox', { name: 'Data type: shelfmark', exact: true })).toHaveValue('String');
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Undo change', exact: true }).click();
  const undone: Locator = await openNode(page, 'Person');

  await expect(undone.getByRole('combobox', { name: 'Data type: shelfmark', exact: true })).toHaveValue('Shelfmark');
  await page.reload();
  const restored: Locator = await openNode(page, 'Person');

  await expect(restored.getByRole('combobox', { name: 'Data type: shelfmark', exact: true })).toHaveValue('Shelfmark');
});
