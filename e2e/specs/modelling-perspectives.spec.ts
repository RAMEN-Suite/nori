import { resolve } from 'node:path';

import { type Locator, type Page } from '@playwright/test';

import { ambiguousRelations } from '../../testing/fixtures/ambiguous-relations';
import { expect, test } from '../support/console-guard';
import {
  addProperty,
  chooseProjectFile,
  configureApp,
  createExample,
  createLevel,
  expectSaved,
  openNode,
} from '../support/workspace';

async function refineText(page: Page, group: string): Promise<void> {
  const bases: Locator = page.getByRole('region', { name: 'Base nodes', exact: true });

  await bases.getByRole('list', { name: group, exact: true }).getByRole('button', { name: 'Refine Text', exact: true }).click();
  const name: Locator = page.getByRole('region', { name: 'Refinements', exact: true }).getByRole('textbox');

  await name.fill('Paragraph');
  await name.press('Enter');
  await expect(name).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'Model graph', exact: true }).getByRole('button', { name: 'Paragraph, Text', exact: true }),
  ).toBeVisible();
}

test('creates a higher model level and persists a refinement of the level below', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await createExample(page);
  await page.getByRole('button', { name: 'Create level', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Create level', exact: true });

  await dialog.getByRole('textbox', { name: 'Level name', exact: true }).fill('Research');
  await dialog.getByRole('button', { name: 'Create level', exact: true }).click();
  const levels: Locator = page.getByRole('list', { name: 'Model levels', exact: true });

  await expect(levels.getByRole('button', { name: 'Research', exact: true })).toHaveAttribute('aria-current', 'page');
  await refineText(page, 'Correspondence');
  await expectSaved(page);
  await page.reload();

  await expect(levels.getByRole('button', { name: 'Research', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByRole('region', { name: 'Model graph', exact: true }).getByRole('button', { name: 'Paragraph, Text', exact: true }),
  ).toBeVisible();
});

async function expectPropertyOrder(editor: Locator, names: readonly string[]): Promise<void> {
  const fields: Locator = editor
    .getByRole('list', { name: 'Properties', exact: true })
    .getByRole('textbox', { name: /^Property name:/ });

  await expect(fields).toHaveCount(names.length);

  for (const [index, name] of names.entries()) await expect(fields.nth(index)).toHaveValue(name);
}

test('keeps renamed, retyped and reordered properties after reload', async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
  const editor: Locator = await openNode(page, 'Person');

  await addProperty(editor, 'nickname');
  await addProperty(editor, 'sequence');
  const name: Locator = editor
    .getByRole('list', { name: 'Properties', exact: true })
    .getByRole('textbox', { name: /^Property name:/ })
    .first();

  await expect(name).toHaveValue('nickname');
  await name.fill('displayName');
  await name.press('Enter');
  await expect(editor).toHaveAttribute('aria-busy', 'false');
  await editor.getByRole('combobox', { name: 'Data type: displayName', exact: true }).click();
  await page.getByRole('option', { name: 'Integer', exact: true }).click();

  await expectPropertyOrder(editor, ['displayName', 'sequence']);
  await editor.getByRole('button', { name: 'Reorder sequence', exact: true }).press('Alt+ArrowUp');

  await expectPropertyOrder(editor, ['sequence', 'displayName']);
  await expect(editor).toHaveAttribute('aria-busy', 'false');
  await expectSaved(page);
  await page.reload();
  const restored: Locator = await openNode(page, 'Person');

  await expectPropertyOrder(restored, ['sequence', 'displayName']);
  await expect(restored.getByRole('combobox', { name: 'Data type: displayName', exact: true })).toHaveValue('Integer');
});

test('keeps an inherited property read-only and opens its editable source', async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
  await refineText(page, 'Correspondence');
  const editor: Locator = await openNode(page, 'Paragraph');
  const inherited: Locator = editor.getByRole('textbox', { name: /^Property name: text\b/ });

  await expect(inherited).toHaveValue('text');
  await expect(inherited).toBeDisabled();
  await expect(editor.getByRole('combobox', { name: 'Data type: text', exact: true })).toBeDisabled();
  await editor.getByRole('button', { name: 'Go to Text', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'Rename node', exact: true })).toHaveText('Text');
  await expect(editor.getByRole('textbox', { name: /^Property name: text\b/ })).toBeEnabled();
  await expect(editor.getByRole('textbox', { name: /^Property name: text\b/ })).toHaveValue('text');
});

test('signals imported model issues at the validation entry and lists their count', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await configureApp(page);
  await chooseProjectFile(page, resolve('testing/fixtures/abbw-validation-issues.json'));
  const validation: Locator = page.getByRole('button', { name: 'Model validation', exact: true });

  await expect(validation).toHaveAttribute('aria-description', '6 issues');
  await validation.click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });

  await expect(dialog.getByRole('region', { name: 'Issues', exact: true }).getByRole('button')).toHaveCount(6);
  await expect(dialog).toContainText('6 issues');
});

async function selectEndpoints(graph: Locator): Promise<void> {
  await graph.getByRole('button', { name: 'Passage, Text', exact: true }).press('Enter');
  await graph.getByRole('button', { name: 'Witness, Collection', exact: true }).press('Enter');
}

async function importRelationshipChoices(page: Page): Promise<void> {
  await configureApp(page);
  await chooseProjectFile(page, {
    name: 'relations.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(ambiguousRelations())),
  });
  await page
    .getByRole('list', { name: 'Model levels', exact: true })
    .getByRole('button', { name: 'Research', exact: true })
    .click();
}

test('cancels an ambiguous relationship choice and persists only the chosen definition', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await importRelationshipChoices(page);
  const graph: Locator = page.getByRole('region', { name: 'Model graph', exact: true });
  const edge: Locator = graph.getByRole('button', { name: 'Select CONTAINED_IN from Passage to Witness', exact: true });

  await expect(edge).toHaveCount(0);
  await page.getByRole('button', { name: 'Draw relationship', exact: true }).click();
  await selectEndpoints(graph);
  const choice: Locator = page.getByRole('dialog', { name: 'Relationship type', exact: true });

  await expect(choice.getByRole('button', { name: /CONTAINED_IN/ })).toBeVisible();
  await expect(choice.getByRole('button', { name: /PART_OF/ })).toBeVisible();
  await choice.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(choice).toHaveCount(0);

  await expect(edge).toHaveCount(0);

  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await graph.click({ position: { x: 10, y: 10 } });
  await expect(page).toHaveURL(/#\/ws\/[^/]+\/2$/);
  await page.getByRole('button', { name: 'Draw relationship', exact: true }).click();
  await selectEndpoints(graph);
  await choice.getByRole('button', { name: /CONTAINED_IN/ }).click();
  await page.getByRole('button', { name: 'Select', exact: true }).click();

  await expect(edge).toBeVisible();
  await expect(graph.getByRole('button', { name: 'Select PART_OF from Passage to Witness', exact: true })).toHaveCount(0);
  await expectSaved(page);
  await page.reload();

  await expect(edge).toBeVisible();
});

async function closeEditor(editor: Locator): Promise<void> {
  await editor.getByRole('button', { name: 'Close', exact: true }).first().click();
  await expect(editor).toHaveCount(0);
}

test('blocks node-local undo for another node’s latest edit while global undo retains the earlier node change', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await createExample(page);
  const person: Locator = await openNode(page, 'Person');

  await addProperty(person, 'nickname');
  await closeEditor(person);
  const text: Locator = await openNode(page, 'Text');

  await addProperty(text, 'sequence');
  await closeEditor(text);
  const revisited: Locator = await openNode(page, 'Person');

  await expect(revisited.getByRole('button', { name: 'Undo change', exact: true })).toBeDisabled();
  await expect(revisited.getByRole('textbox', { name: 'Property name: nickname', exact: true })).toBeVisible();
  await closeEditor(revisited);
  await page.getByRole('button', { name: 'Undo change', exact: true }).click();
  const undone: Locator = await openNode(page, 'Text');

  await expect(undone.getByRole('textbox', { name: 'Property name: sequence', exact: true })).toHaveCount(0);
  await closeEditor(undone);
  const retained: Locator = await openNode(page, 'Person');

  await expect(retained.getByRole('textbox', { name: 'Property name: nickname', exact: true })).toBeVisible();
});

test('lists dependent levels before removing a level and keeps every level on cancel', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await createExample(page);
  await createLevel(page, 'Research');
  await createLevel(page, 'Archive');
  const levels: Locator = page.getByRole('list', { name: 'Model levels', exact: true });
  const remove: Locator = levels.getByRole('button', { name: 'Remove Research', exact: true });
  const dialog: Locator = page.getByRole('dialog', { name: 'Remove model level?', exact: true });

  await remove.click();
  await dialog.getByRole('button', { name: '1 model level will be removed', exact: true }).click();
  const dependants: Locator = dialog.getByRole('complementary', { name: 'Dependent model levels', exact: true });

  await expect(dependants.getByRole('listitem')).toHaveCount(1);
  await expect(dependants.getByRole('button', { name: 'View Archive in the workspace', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await expect(levels.getByRole('button', { name: /^Remove / })).toHaveCount(3);
  await remove.click();
  await dialog.getByRole('button', { name: 'Remove level', exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await expect(levels.getByRole('button', { name: 'Remove Correspondence', exact: true })).toBeVisible();
  await expect(levels.getByRole('button', { name: 'Research', exact: true })).toHaveCount(0);
  await expect(levels.getByRole('button', { name: 'Archive', exact: true })).toHaveCount(0);
  await page.reload();

  await expect(levels.getByRole('button', { name: 'Correspondence', exact: true })).toBeVisible();
  await expect(levels.getByRole('button', { name: 'Research', exact: true })).toHaveCount(0);
  await expect(levels.getByRole('button', { name: 'Archive', exact: true })).toHaveCount(0);
});
