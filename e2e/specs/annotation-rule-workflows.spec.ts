import { type Locator, type Page } from '@playwright/test';

import { tab } from '../support/keyboard';
import { expect, test } from '../support/console-guard';
import { createExample, expectSaved, openNode } from '../support/workspace';

async function expectPropertyNames(properties: Locator, names: readonly string[]): Promise<void> {
  const fields: Locator = properties
    .getByRole('list', { name: 'Properties', exact: true })
    .getByRole('textbox', { name: 'Property name', exact: true });

  await expect(fields).toHaveCount(names.length);

  for (const [index, name] of names.entries()) await expect(fields.nth(index)).toHaveValue(name);
}

async function openParagraph(page: Page): Promise<Locator> {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor.getByRole('button', { name: 'paragraph', exact: true }).click();
  await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).toHaveValue('paragraph');

  return editor;
}

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
});

/** Adds a References rule for Person, limits it to one link and extends it to Place. */
async function addOptionalReferencesRule(page: Page, references: Locator): Promise<void> {
  const targets: Locator = page.getByRole('dialog', { name: 'Edit targets', exact: true });

  await references.getByRole('button', { name: 'Add relationship rule — References', exact: true }).click();
  await targets.getByRole('button', { name: 'Person', exact: true }).click();

  await expect(references.getByRole('button', { name: 'Person: any number per annotation', exact: true })).toHaveText('0…∞');
  await references.getByRole('button', { name: 'Person: any number per annotation', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'References per annotation', exact: true })
    .getByRole('button', { name: 'Optional 0…1', exact: true })
    .click();
  await page.keyboard.press('Escape');
  await references.getByRole('button', { name: 'Edit targets', exact: true }).click();
  await targets.getByRole('button', { name: 'Place', exact: true }).click();
  await page.keyboard.press('Escape');
}

test('adds and edits a relationship rule and keeps the last target of another rule', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openParagraph(page);
  const references: Locator = editor.getByRole('region', { name: /^References\b/ });
  const targets: Locator = page.getByRole('dialog', { name: 'Edit targets', exact: true });

  await addOptionalReferencesRule(page, references);

  await expect(references.getByRole('button', { name: 'Person', exact: true })).toBeVisible();
  await expect(references.getByRole('button', { name: 'Place', exact: true })).toBeVisible();
  await expect(references.getByRole('button', { name: 'Up to one of these targets per annotation', exact: true })).toHaveText(
    '0…1',
  );
  await editor
    .getByRole('region', { name: /^Annotates\b/ })
    .getByRole('button', { name: 'Edit targets', exact: true })
    .click();
  await targets.getByRole('button', { name: 'Text', exact: true }).click();

  await expect(targets.getByRole('alert')).toHaveText('Keep at least one target. Use Remove rule to remove all targets.');
  await expect(targets.getByRole('button', { name: 'Text', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expectEditable(references);
  await expectSaved(page);
  await page.reload();
  const reopened: Locator = await openParagraph(page);

  await expect(
    reopened
      .getByRole('region', { name: /^References\b/ })
      .getByRole('button', { name: 'Up to one of these targets per annotation', exact: true }),
  ).toBeVisible();
  await expect(
    reopened.getByRole('region', { name: /^Annotates\b/ }).getByRole('button', { name: 'Text', exact: true }),
  ).toBeVisible();
});

test('removes a relationship rule after confirmation and keeps the modelled relationship', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openParagraph(page);
  const references: Locator = editor.getByRole('region', { name: /^References\b/ });

  await addOptionalReferencesRule(page, references);
  await references.getByRole('button', { name: 'Remove rule', exact: true }).click();
  const confirmation: Locator = page.getByRole('dialog', { name: 'Remove relationship rule?', exact: true });

  await expect(confirmation).toContainText('The modelled relationships remain.');
  await confirmation.getByRole('button', { name: 'Remove', exact: true }).click();

  await expect(confirmation).toHaveCount(0);
  await expect(references.getByRole('button', { name: 'Remove rule', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(
    page
      .getByRole('region', { name: 'Model graph', exact: true })
      .getByRole('button', { name: 'Select REFERS_TO from Annotation to Person', exact: true }),
  ).toBeVisible();
});

/** Finds a shape property row by its reorder handle, which carries the property name. */
function shapeProperty(page: Page, properties: Locator, name: string): Locator {
  return properties.getByRole('listitem').filter({ has: page.getByRole('button', { name: `Reorder ${name}`, exact: true }) });
}

/** The shape editor is inert while it saves; typing into it then would be lost on the next render. */
async function expectEditable(properties: Locator): Promise<void> {
  await expect
    .poll((): Promise<boolean> => properties.evaluate((element: Element): boolean => element.closest('[inert]') === null))
    .toBe(true);
}

async function renameShapeProperty(page: Page, properties: Locator, from: string, to: string): Promise<void> {
  const field: Locator = shapeProperty(page, properties, from).getByRole('textbox', { name: 'Property name', exact: true });

  await expectEditable(properties);
  await field.fill(to);
  // The field may save while typing, which renames its row before Enter; keep the focused field.
  await page.keyboard.press('Enter');
}

test('creates, renames, reorders and duplicates annotation properties and refuses a used name', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openParagraph(page);
  const properties: Locator = editor.getByRole('region', { name: 'Properties', exact: true });
  const input: Locator = properties.getByRole('textbox', { name: 'New property…', exact: true });
  const saved: readonly string[] = ['source', 'remark', 'remarkCopy'];

  for (const name of ['note', 'source']) {
    await input.fill(name);
    await input.press('Enter');
    await expect(shapeProperty(page, properties, name)).toBeVisible();
    await expectEditable(properties);
  }

  await renameShapeProperty(page, properties, 'note', 'remark');
  await expect(shapeProperty(page, properties, 'remark')).toBeVisible();
  await expectEditable(properties);
  const reorder: Locator = properties.getByRole('button', { name: 'Reorder source', exact: true });

  await expect(reorder).toBeEnabled();
  await reorder.press('Alt+ArrowUp');

  await expectPropertyNames(properties, ['source', 'remark']);
  await expectEditable(properties);
  await shapeProperty(page, properties, 'remark').getByRole('button', { name: 'Duplicate property', exact: true }).click();

  await expectPropertyNames(properties, saved);
  await expectEditable(properties);
  await renameShapeProperty(page, properties, 'source', 'remark');
  const source: Locator = shapeProperty(page, properties, 'source');

  await expect(source.getByRole('textbox', { name: 'Property name', exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(source.getByRole('alert')).toHaveText(
    'This name is already used on this node, including inherited properties. Choose another name.',
  );
  await source.getByRole('textbox', { name: 'Property name', exact: true }).press('Escape');
  await expectEditable(properties);
  await expectSaved(page);
  await page.reload();
  const reopened: Locator = await openParagraph(page);

  await expectPropertyNames(reopened.getByRole('region', { name: 'Properties', exact: true }), saved);
});

test(
  'pages vocabulary categories and adds a search result using only the keyboard',
  { tag: '@smoke' },
  async ({ page }: { page: Page }): Promise<void> => {
    const editor: Locator = await openNode(page, 'Annotation');

    await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
    const categories: Locator = editor.getByRole('region', { name: 'Annotation vocabulary', exact: true });
    const images: Locator = categories.getByRole('button', { name: 'Images & scans Figures & seals', exact: true });

    await expect(images).toHaveCount(0);
    await categories.getByRole('button', { name: 'Next suggestions', exact: true }).focus();
    await page.keyboard.press('Enter');

    await expect(images).toBeVisible();
    await tab(page, 'backward');

    await expect(images).toBeFocused();
    await page.keyboard.press('Enter');
    const dialog: Locator = page.getByRole('dialog', { name: 'Annotation vocabulary', exact: true });
    const search: Locator = dialog.getByRole('searchbox', { name: 'Find an annotation type…', exact: true });

    await expect(dialog.getByRole('button', { name: 'Images & scans', exact: true })).toHaveAttribute('aria-pressed', 'true');

    for (
      let presses: number = 0;
      presses < 40 && !(await search.evaluate((element: Element): boolean => element === document.activeElement));
      presses++
    )
      await tab(page);

    await expect(search).toBeFocused();
    await page.keyboard.type('watermark');
    const results: Locator = dialog.getByRole('list', { name: 'Search results', exact: true }).getByRole('button');

    await expect(search).toHaveValue('watermark');
    await expect(results).toHaveCount(1);
    await expect(results).toHaveAccessibleName('Create: watermark');
    await tab(page, 'backward');

    await expect(dialog.getByRole('button', { name: 'Create: watermark', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(dialog.getByRole('button', { name: 'Added: watermark', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');

    await expect(dialog).toHaveCount(0);
    await expect(images).toBeFocused();
    await expect(editor.getByRole('button', { name: 'watermark', exact: true })).toBeVisible();
  },
);
