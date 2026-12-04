import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, expectSaved, openNode } from '../support/workspace';

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
});

test(
  'creates a property with the selected data type and closes the editor',
  { tag: '@smoke' },
  async ({ page }: { page: Page }): Promise<void> => {
    const editor: Locator = await openNode(page, 'Person');
    const draft: Locator = editor.getByRole('group', { name: 'New property…', exact: true });

    await draft.getByRole('textbox', { name: 'New property…', exact: true }).fill('age');
    await draft.getByRole('combobox', { name: 'Data type', exact: true }).click();
    await page.getByRole('option', { name: 'Integer', exact: true }).click();

    await expect(editor.getByRole('textbox', { name: 'Property name: age', exact: true })).toHaveValue('age');
    await expect(editor.getByRole('combobox', { name: 'Data type: age', exact: true })).toHaveValue('Integer');
    await editor.getByRole('button', { name: 'Close', exact: true }).click();

    await expect(editor).toHaveCount(0);
    await expectSaved(page);
    await page.reload();
    const reopened: Locator = await openNode(page, 'Person');

    await expect(reopened.getByRole('textbox', { name: 'Property name: age', exact: true })).toHaveValue('age');
  },
);

test('saves a named property when closing without pressing Enter or plus', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Person');

  await editor.getByRole('textbox', { name: 'New property…', exact: true }).fill('occupation');
  await editor.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(editor).toHaveCount(0);
  const reopened: Locator = await openNode(page, 'Person');

  await expect(reopened.getByRole('textbox', { name: 'Property name: occupation', exact: true })).toHaveValue('occupation');
});

test('creates an annotation property after selecting its data type', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor.getByRole('button', { name: 'paragraph', exact: true }).click();
  const draft: Locator = editor.getByRole('group', { name: 'New property…', exact: true });

  await draft.getByRole('textbox').fill('sequence');
  await draft.getByRole('combobox', { name: 'Data type', exact: true }).click();
  await page.getByRole('option', { name: 'Integer', exact: true }).click();

  await expect(
    editor.getByRole('list', { name: 'Properties', exact: true }).getByRole('textbox', { name: 'Property name', exact: true }),
  ).toHaveValue('sequence');
  await expect(editor.getByRole('list', { name: 'Properties', exact: true }).getByRole('combobox')).toHaveValue('Integer');
  await editor.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(editor).toHaveCount(0);
});

test('creates a property with multiple values after toggling the new row', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Person');
  const draft: Locator = editor.getByRole('group', { name: 'New property…', exact: true });

  await draft.getByRole('textbox').fill('aliases');
  await draft.getByRole('button', { name: 'Allow multiple values: Data type', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'Property name: aliases', exact: true })).toHaveValue('aliases');
  await expect(editor.getByRole('button', { name: 'Allow multiple values: Data type: aliases', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await editor.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(editor).toHaveCount(0);
});

test('keeps new-row options chosen before entering a name', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Person');
  const draft: Locator = editor.getByRole('group', { name: 'New property…', exact: true });

  await draft.getByRole('combobox', { name: 'Data type', exact: true }).click();
  await page.getByRole('option', { name: 'Integer', exact: true }).click();
  await draft.getByRole('button', { name: 'Allow multiple values: Data type', exact: true }).click();
  await expect(
    editor.getByRole('list', { name: 'Properties', exact: true }).getByRole('textbox', { name: /^Property name:/ }),
  ).toHaveCount(0);
  await draft.getByRole('textbox').fill('years');
  await editor.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(editor).toHaveCount(0);
  const reopened: Locator = await openNode(page, 'Person');

  await expect(reopened.getByRole('combobox', { name: 'Data type: years', exact: true })).toHaveValue('Integer');
  await expect(reopened.getByRole('button', { name: 'Allow multiple values: Data type: years', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
