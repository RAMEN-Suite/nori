import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample } from '../support/workspace';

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
