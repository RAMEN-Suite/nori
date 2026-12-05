import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { addProperty, createExample, expectSaved, openNode } from '../support/workspace';

async function propertySettings(page: Page, editor: Locator, name: string): Promise<Locator> {
  await editor.getByRole('button', { name: `Settings for ${name}`, exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: `Settings for ${name}`, exact: true });

  await expect(dialog).toBeVisible();

  return dialog;
}

async function closeSettings(dialog: Locator): Promise<void> {
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

async function retype(page: Page, editor: Locator, property: string, type: string): Promise<void> {
  await editor.getByRole('combobox', { name: `Data type: ${property}`, exact: true }).click();
  await page.getByRole('option', { name: type, exact: true }).click();
  await expect(editor.getByRole('combobox', { name: `Data type: ${property}`, exact: true })).toHaveValue(type);
  await expect(editor).toHaveAttribute('aria-busy', 'false');
}

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
});

test('keeps the last valid value rules when limits or allowed values are invalid', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Person');

  await addProperty(editor, 'age');
  await retype(page, editor, 'age', 'Integer');
  const dialog: Locator = await propertySettings(page, editor, 'age');

  await dialog.getByRole('tab', { name: 'Validation rules', exact: true }).click();
  const minimum: Locator = dialog.getByRole('spinbutton', { name: 'Minimum', exact: true });
  const maximum: Locator = dialog.getByRole('spinbutton', { name: 'Maximum', exact: true });
  const allowed: Locator = dialog.getByRole('textbox', { name: 'Allowed values', exact: true });

  await minimum.fill('0');
  await minimum.press('Tab');
  await maximum.fill('120');
  await maximum.press('Tab');
  await maximum.fill('-5');
  await maximum.press('Tab');

  await expect(maximum).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByRole('alert')).toHaveText('Use valid limits with the minimum no greater than the maximum.');
  await maximum.fill('120');
  await maximum.press('Tab');

  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await allowed.fill('18\nadult\n200');
  await allowed.press('Tab');

  await expect(allowed).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByRole('alert')).toHaveText('Enter valid values matching these rules.');
  await closeSettings(dialog);
  await expect(editor).toHaveAttribute('aria-busy', 'false');
  await expectSaved(page);
  await page.reload();
  const reopened: Locator = await propertySettings(page, await openNode(page, 'Person'), 'age');

  await reopened.getByRole('tab', { name: 'Validation rules', exact: true }).click();

  await expect(reopened.getByRole('spinbutton', { name: 'Minimum', exact: true })).toHaveValue('0');
  await expect(reopened.getByRole('spinbutton', { name: 'Maximum', exact: true })).toHaveValue('120');
  await expect(reopened.getByRole('textbox', { name: 'Allowed values', exact: true })).toHaveValue('');
  await expect(reopened.getByRole('alert')).toHaveCount(0);
});

test('adds allowed values of a data type by name and keeps them after a reload', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const dialog: Locator = page.getByRole('dialog', { name: 'Data type settings', exact: true });
  const name: Locator = dialog.getByRole('textbox', { name: 'New value', exact: true });
  const stored: Locator = dialog.getByRole('textbox', { name: 'Stored value', exact: true });

  await page.getByRole('button', { name: 'Edit data types', exact: true }).click();
  await dialog.getByRole('button', { name: 'New data type in Correspondence', exact: true }).click();
  await dialog.getByRole('textbox', { name: /^Type name/ }).fill('Status');
  await name.fill('final copy');

  await expect(stored).toHaveAttribute('placeholder', 'final_copy');
  await name.press('Enter');

  await expect(name).toBeFocused();
  await expect(name).toHaveValue('');
  await name.fill('Draft');
  await stored.fill('draft');
  await stored.press('Enter');
  await name.fill('Draft');
  await name.press('Enter');

  await expect(dialog.getByRole('alert')).toHaveText('This name is already used.');
  await name.press('Escape');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expectSaved(page);
  await page.reload();
  await page.getByRole('button', { name: 'Edit data types', exact: true }).click();
  await dialog.getByRole('button', { name: 'Status', exact: true }).click();

  const names: Locator = dialog.getByRole('textbox', { name: 'Name', exact: true });
  const values: Locator = dialog.getByRole('textbox', { name: 'Value', exact: true });

  await expect(names).toHaveCount(2);
  await expect(names.nth(0)).toHaveValue('final copy');
  await expect(values.nth(0)).toHaveValue('final_copy');
  await expect(names.nth(1)).toHaveValue('Draft');
  await expect(values.nth(1)).toHaveValue('draft');
});

test('saves cardinality presets and custom bounds on a property and a relationship end', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Letter');

  await addProperty(editor, 'recipient');
  await editor.getByRole('button', { name: 'Allow multiple values: Data type: recipient', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'Allow multiple values: Data type: recipient', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const settings: Locator = await propertySettings(page, editor, 'recipient');

  await settings.getByRole('tab', { name: 'List settings', exact: true }).click();
  await settings.getByRole('spinbutton', { name: 'Minimum values', exact: true }).fill('1');
  await settings.getByRole('spinbutton', { name: 'Minimum values', exact: true }).press('Tab');
  await settings.getByRole('spinbutton', { name: 'Maximum values', exact: true }).fill('3');
  await settings.getByRole('spinbutton', { name: 'Maximum values', exact: true }).press('Tab');
  await closeSettings(settings);
  await editor.getByRole('button', { name: 'Relationships', exact: true }).click();
  await editor.getByRole('button', { name: 'Target · Corpus · Count: 0…∞', exact: true }).click();
  const bounds: Locator = page.getByRole('dialog', { name: 'Target · Corpus', exact: true });

  await bounds.getByRole('button', { name: 'Required 1', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'Target · Corpus · Count: 1', exact: true })).toBeVisible();
  await expect(editor).toHaveAttribute('aria-busy', 'false');
  await editor.getByRole('button', { name: 'Target · Corpus · Count: 1', exact: true }).click();
  await bounds.getByRole('spinbutton', { name: 'Max', exact: true }).fill('4');
  await bounds.getByRole('spinbutton', { name: 'Max', exact: true }).press('Enter');

  await expect(editor.getByRole('button', { name: 'Target · Corpus · Count: 1…4', exact: true })).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Undo change', exact: true })).toBeEnabled();
  await page.reload();
  const reopened: Locator = await openNode(page, 'Letter');
  const reopenedSettings: Locator = await propertySettings(page, reopened, 'recipient');

  await reopenedSettings.getByRole('tab', { name: 'List settings', exact: true }).click();

  await expect(reopenedSettings.getByRole('spinbutton', { name: 'Minimum values', exact: true })).toHaveValue('1');
  await expect(reopenedSettings.getByRole('spinbutton', { name: 'Maximum values', exact: true })).toHaveValue('3');
  await closeSettings(reopenedSettings);
  await reopened.getByRole('button', { name: 'Relationships', exact: true }).click();

  await expect(reopened.getByRole('button', { name: 'Target · Corpus · Count: 1…4', exact: true })).toBeVisible();
});

test('marks a required property assigned automatically in the list and explains why another ID is unavailable', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Person');

  await addProperty(editor, 'gnd');
  const settings: Locator = await propertySettings(page, editor, 'gnd');

  await settings.getByRole('switch', { name: 'Require a value', exact: true }).click();
  await settings.getByRole('switch', { name: 'Assigned automatically', exact: true }).click();

  await expect(settings.getByRole('switch', { name: 'Use as ID', exact: true })).toBeDisabled();
  await expect(settings.getByRole('list', { name: 'Usage', exact: true })).toContainText(
    'uuid is already the ID, including inherited properties.',
  );
  await closeSettings(settings);
  await expect(editor).toHaveAttribute('aria-busy', 'false');
  await expectSaved(page);
  await page.reload();
  const row: Locator = (await openNode(page, 'Person'))
    .getByRole('list', { name: 'Properties', exact: true })
    .getByRole('listitem')
    .filter({ has: page.getByRole('textbox', { name: 'Property name: gnd, Required', exact: true }) });

  await expect(row.getByRole('img', { name: 'Assigned automatically', exact: true })).toBeVisible();
  await expect(row.getByRole('img', { name: 'ID', exact: true })).toHaveCount(0);
});

test('pages property suggestions with buttons and arrow keys and adds one in a single click', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Text');
  const suggestions: Locator = page.getByRole('region', { name: 'Property suggestions', exact: true });
  const previous: Locator = suggestions.getByRole('button', { name: 'Previous suggestions', exact: true });
  const next: Locator = suggestions.getByRole('button', { name: 'Next suggestions', exact: true });
  const language: Locator = suggestions.getByRole('button', { name: 'Add language e.g. en, de', exact: true });
  const mediaType: Locator = suggestions.getByRole('button', { name: 'Add media type e.g. image/png', exact: true });

  await expect(previous).toBeDisabled();
  await expect(language).toBeVisible();
  await next.click();

  await expect(mediaType).toBeVisible();
  await expect(language).toHaveCount(0);
  await expect(next).toBeDisabled();
  await mediaType.press('ArrowLeft');

  await expect(language).toBeVisible();
  await expect(previous).toBeDisabled();
  await page.keyboard.press('ArrowRight');

  await expect(mediaType).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await language.click();

  await expect(editor.getByRole('textbox', { name: 'Property name: language', exact: true })).toHaveValue('language');
  await expect(language).toHaveCount(0);
  await expect(editor).toHaveAttribute('aria-busy', 'false');
});
