import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createShelfmark } from '../support/data-types';
import { createExample, openNode } from '../support/workspace';

test('explains a modelling name conflict globally and opens the exact data type', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await createExample(page);
  await createShelfmark(page);
  const nodes: Locator = page.getByRole('region', { name: 'Refinements', exact: true });

  await nodes.getByRole('button', { name: 'Person', exact: true }).dblclick();
  const name: Locator = nodes.getByRole('textbox', { name: 'Node name', exact: true });

  await name.fill('Shelfmark');
  await name.press('Enter');
  const feedback: Locator = page.getByRole('alert').filter({ hasText: 'Name already in use' });

  await expect(feedback).toContainText('Shelfmark is already a data type in Correspondence. Choose another name.');
  await expect(feedback.getByRole('link', { name: 'Shelfmark', exact: true })).toHaveCSS('font-weight', '600');
  await expect(feedback.locator('strong').filter({ hasText: 'Correspondence' })).toBeVisible();
  await expect(nodes.getByRole('alert')).toHaveCount(0);
  await feedback.getByRole('link', { name: 'Shelfmark', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Data type settings', exact: true });

  await expect(dialog.getByRole('textbox', { name: /^Type name\b/ })).toHaveValue('Shelfmark');
  await expect(dialog.getByRole('textbox', { name: 'Text pattern', exact: true })).toHaveValue('^[A-Z]+$');
  await expect(feedback).toHaveCount(0);

  await dialog.getByRole('textbox', { name: /^Type name\b/ }).fill('Person');
  await dialog.getByRole('textbox', { name: 'Text pattern', exact: true }).focus();

  await expect(dialog.getByRole('alert')).toContainText('already');
  await expect(feedback).toHaveCount(0);
});

test('names the conflicting node and navigates to it without changing either node', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await createExample(page);
  const nodes: Locator = page.getByRole('region', { name: 'Refinements', exact: true });

  await nodes.getByRole('button', { name: 'Person', exact: true }).dblclick();
  const name: Locator = nodes.getByRole('textbox', { name: 'Node name', exact: true });

  await name.fill('Letter');
  await name.press('Enter');
  const feedback: Locator = page.getByRole('alert').filter({ hasText: 'Name already in use' });

  await expect(feedback).toContainText('Letter is already a node in Correspondence. Choose another name.');
  await feedback.getByRole('link', { name: 'Letter', exact: true }).click();

  await expect(nodes.getByRole('button', { name: 'Letter', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(nodes.getByRole('button', { name: 'Person', exact: true })).toBeVisible();
  await expect(nodes.getByRole('listitem')).toHaveCount(6);
  await expect(feedback).toHaveCount(0);
});

test('opens the conflicting data type from a node settings dialog', async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
  await createShelfmark(page);
  const editor: Locator = await openNode(page, 'Letter');

  await editor.getByRole('button', { name: 'Edit node', exact: true }).click();
  const nodeDialog: Locator = page.getByRole('dialog', { name: 'Edit node', exact: true });

  await nodeDialog.getByRole('textbox', { name: 'Node name', exact: true }).fill('Shelfmark');
  const feedback: Locator = page.getByRole('alert').filter({ hasText: 'Name already in use' });

  await expect(feedback).toContainText('Shelfmark is already a data type in Correspondence. Choose another name.');
  await feedback.getByRole('link', { name: 'Shelfmark', exact: true }).click();

  await expect(
    page.getByRole('dialog', { name: 'Data type settings', exact: true }).getByRole('textbox', { name: /^Type name\b/ }),
  ).toHaveValue('Shelfmark');
  await expect(nodeDialog).toHaveCount(0);
  await expect(feedback).toHaveCount(0);
});
