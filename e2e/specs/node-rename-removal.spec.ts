import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, expectSaved } from '../support/workspace';

const scenarios: readonly { readonly name: string; readonly draft: string; readonly invalid: boolean }[] = [
  { name: 'unsaved', draft: 'DraftLetter', invalid: false },
  { name: 'invalid', draft: 'Person', invalid: true },
];

for (const scenario of scenarios) {
  test(`removes a node during an ${scenario.name} rename and undoes only the deletion`, async ({
    page,
  }: {
    page: Page;
  }): Promise<void> => {
    await createExample(page);
    const refinements: Locator = page.getByRole('region', { name: 'Refinements', exact: true });

    await refinements.getByRole('button', { name: 'Letter', exact: true }).dblclick();
    const name: Locator = refinements.getByRole('textbox', { name: 'Node name', exact: true });

    await name.fill(scenario.draft);

    if (scenario.invalid) {
      await name.press('Enter');
      await expect(page.getByRole('alert').filter({ hasText: 'Name already in use' })).toContainText('Person');
    }

    await expect(name).toHaveValue(scenario.draft);
    await refinements.getByRole('button', { name: 'Remove Letter', exact: true }).click();
    const dialog: Locator = page.getByRole('dialog', { name: 'Remove node?', exact: true });

    await expect(dialog).toContainText('Removing Letter');
    await dialog.getByRole('button', { name: 'Remove node', exact: true }).click();

    await expect(refinements.getByRole('listitem')).toHaveCount(5);
    await page.getByRole('button', { name: 'Undo change', exact: true }).click();

    await expect(refinements.getByRole('listitem')).toHaveCount(6);
    await expect(refinements.getByRole('button', { name: 'Letter', exact: true })).toBeVisible();
    await expect(refinements.getByRole('button', { name: 'DraftLetter', exact: true })).toHaveCount(0);
  });
}

test('renames a node inline: Escape keeps the name, a used name is refused and Enter saves', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await createExample(page);
  const refinements: Locator = page.getByRole('region', { name: 'Refinements', exact: true });
  const place: Locator = refinements.getByRole('button', { name: 'Place', exact: true });
  const name: Locator = refinements.getByRole('textbox', { name: 'Node name', exact: true });

  await place.dblclick();
  await name.fill('Location');
  await name.press('Escape');

  await expect(name).toHaveCount(0);
  await expect(place).toBeVisible();
  await place.dblclick();
  await name.fill('Person');
  await name.press('Enter');

  await expect(page.getByRole('alert').filter({ hasText: 'Name already in use' })).toContainText(
    'Person is already a node in Correspondence.',
  );
  await expect(name).toHaveValue('Person');
  await name.fill('Location');
  await name.press('Enter');

  await expect(name).toHaveCount(0);
  await expect(refinements.getByRole('button', { name: 'Location', exact: true })).toBeVisible();
  await expectSaved(page);
  await page.reload();

  await expect(refinements.getByRole('button', { name: 'Location', exact: true })).toBeVisible();
  await expect(place).toHaveCount(0);
});
