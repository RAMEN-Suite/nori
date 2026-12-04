import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { addProperty, createExample, expectSaved, openNode } from '../support/workspace';

test('refines a node from the current level through the base-node catalogue', async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
  const catalogue: Locator = page.getByRole('region', { name: 'Base nodes', exact: true });
  const local: Locator = catalogue.getByRole('list', { name: 'Correspondence', exact: true });
  const refinements: Locator = page.getByRole('region', { name: 'Refinements', exact: true });

  await expect(local.getByRole('button', { name: 'Text', exact: true })).toBeVisible();
  await expect(local.getByRole('button', { name: 'Add base node Text', exact: true })).toHaveCount(0);
  await expect(catalogue.getByRole('list', { name: 'RAMEN', exact: true })).toBeVisible();
  await expect(refinements.getByRole('listitem')).toHaveCount(6);

  await local.getByRole('button', { name: 'Refine Text', exact: true }).click();
  const name: Locator = refinements.getByRole('textbox');

  await name.fill('Paragraph');
  await name.press('Enter');

  await expect(
    refinements.getByRole('list', { name: 'Text', exact: true }).getByRole('button', { name: 'Paragraph', exact: true }),
  ).toBeVisible();
  await expect(refinements.getByRole('listitem')).toHaveCount(7);
  await expect(
    page.getByRole('region', { name: 'Model graph', exact: true }).getByRole('button', { name: 'Paragraph, Text', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo change', exact: true })).toBeEnabled();
  await page.reload();

  await expect(
    refinements.getByRole('list', { name: 'Text', exact: true }).getByRole('button', { name: 'Paragraph', exact: true }),
  ).toBeVisible();
  await expect(local.getByRole('button', { name: 'Paragraph', exact: true })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Model graph', exact: true }).getByRole('button', { name: 'Paragraph, Text', exact: true }),
  ).toBeVisible();
});

test('duplicates a node with a free copy name and its local properties', async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
  const editor: Locator = await openNode(page, 'Person');

  await addProperty(editor, 'birthDate');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const entities: Locator = page
    .getByRole('region', { name: 'Refinements', exact: true })
    .getByRole('list', { name: 'Entity', exact: true });
  // Every row offers "Duplicate node"; scope it to the Person row.
  const duplicate: Locator = entities
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: 'Person', exact: true }) })
    .getByRole('button', { name: 'Duplicate node', exact: true });

  await duplicate.click();
  await expect(entities.getByRole('button', { name: 'PersonCopy', exact: true })).toBeVisible();
  await duplicate.click();

  await expect(entities.getByRole('button', { name: 'PersonCopy2', exact: true })).toBeVisible();
  await expectSaved(page);
  await page.reload();
  await entities.getByRole('button', { name: 'PersonCopy', exact: true }).click();
  const details: Locator = page.getByRole('list', { name: 'From Correspondence', exact: true });

  await expect(page.getByRole('heading', { level: 1, name: 'PersonCopy', exact: true })).toBeVisible();
  await expect(details.getByRole('listitem')).toHaveCount(1);
  await expect(details.getByRole('button', { name: /^birthDate String/ })).toBeVisible();
});
