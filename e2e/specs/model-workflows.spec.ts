import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, expectSaved, openNode } from '../support/workspace';

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
});

test('keeps a renamed node after reloading the project', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Letter');

  await editor.getByRole('button', { name: 'Edit node', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Edit node' });

  await dialog.getByRole('textbox', { name: 'Node name', exact: true }).fill('Witness');
  await dialog.getByRole('textbox', { name: 'Description (optional)' }).focus();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'Rename node' })).toHaveText('Witness');
  await expect(editor).toHaveAttribute('aria-busy', 'false');
  await page.reload();
  const refinements: Locator = page.getByRole('region', { name: 'Refinements', exact: true });

  await expect(refinements.getByRole('button', { name: 'Witness', exact: true })).toBeVisible();
  await expect(refinements.getByRole('button', { name: 'Letter', exact: true })).toHaveCount(0);
});

test('can undo and redo a property edit inside the editor without losing it after reload', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Person');
  const toolbar: Locator = editor;
  const undo: Locator = toolbar.getByRole('button', { name: 'Undo change', exact: true });
  const redo: Locator = toolbar.getByRole('button', { name: 'Redo change', exact: true });

  await expect(undo).toBeVisible();
  await expect(undo).toBeDisabled();
  await expect(redo).toBeVisible();
  await expect(redo).toBeDisabled();
  await editor.getByRole('textbox', { name: 'New property…', exact: true }).fill('occupation');
  await editor.getByRole('button', { name: 'Create property', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'Property name: occupation', exact: true })).toHaveValue('occupation');
  await expect(undo).toBeEnabled();
  await undo.click();

  await expect(editor.getByRole('textbox', { name: 'Property name: occupation', exact: true })).toHaveCount(0);
  await expect(redo).toBeEnabled();
  await redo.click();

  await expect(editor.getByRole('textbox', { name: 'Property name: occupation', exact: true })).toHaveValue('occupation');
  await expect(redo).toBeDisabled();
  // Pending edits also disable Redo; Undo returns only once the redone step is saved.
  await expect(undo).toBeEnabled();
  await page.reload();
  const reopened: Locator = await openNode(page, 'Person');

  await expect(reopened.getByRole('textbox', { name: 'Property name: occupation', exact: true })).toHaveValue('occupation');
});

test('edits annotation targets and opens a selected node through its chip', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor.getByRole('button', { name: 'paragraph', exact: true }).click();
  const section: Locator = editor.getByRole('region', { name: /^Annotates\b/ });

  await section.getByRole('button', { name: 'Edit targets', exact: true }).click();
  const picker: Locator = page.getByRole('dialog', { name: 'Edit targets', exact: true });

  await expect(picker.getByRole('button', { name: 'Text', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await picker.getByRole('button', { name: 'Letter', exact: true }).click();

  await expect(section.getByRole('button', { name: 'Letter', exact: true })).toBeVisible();

  await page.keyboard.press('Escape');
  await section.getByRole('button', { name: 'Letter', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'Rename node' })).toHaveText('Letter');
  await expect(editor.getByRole('button', { name: 'Back to Annotation', exact: true })).toBeEnabled();
  await editor.getByRole('button', { name: 'Back to Annotation', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'Rename node' })).toHaveText('Annotation');
  await expect(editor.getByRole('button', { name: 'Annotations', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).toHaveValue('paragraph');
  await editor.getByRole('button', { name: 'Forward to Letter', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'Rename node' })).toHaveText('Letter');
});

test('opens an annotation vocabulary category without stale dialog inputs', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor
    .getByRole('region', { name: 'Annotation vocabulary', exact: true })
    .getByRole('button', { name: /Text structure/ })
    .click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Annotation vocabulary', exact: true });
  const choices: Locator = dialog.getByRole('list', { name: 'Text structure', exact: true });

  await expect(choices).toBeVisible();
  await expect(choices.getByRole('button').first()).toBeVisible();
});

test('reviews a node deletion, cancels it, and restores the cascade in one undo step', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const graph: Locator = page.getByRole('region', { name: 'Model graph', exact: true });
  const edge: Locator = graph.getByRole('button', { name: 'Select PART_OF from Letter to Corpus', exact: true });

  await expect(edge).toBeVisible();
  await page.getByRole('button', { name: 'Remove Letter', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Remove node?', exact: true });

  await dialog.getByRole('button', { name: '3 relationships will be removed', exact: true }).click();
  await expect(dialog.getByRole('complementary', { name: 'Affected relationships' })).toContainText(/Letter\s*to\s*Corpus/);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();

  await expect(edge).toBeVisible();
  await page.getByRole('button', { name: 'Remove Letter', exact: true }).click();
  await dialog.getByRole('button', { name: 'Remove node', exact: true }).click();

  await expect(graph.getByRole('button', { name: 'Letter, Collection', exact: true })).toHaveCount(0);
  await expect(edge).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo change', exact: true }).click();

  await expect(graph.getByRole('button', { name: 'Letter, Collection', exact: true })).toBeVisible();
  await expect(edge).toBeVisible();
  await expect(page.getByRole('button', { name: 'Redo change', exact: true })).toBeEnabled();
  await page.reload();

  await expect(edge).toBeVisible();
});

test('adds a vocabulary annotation with its properties and keeps it after reload', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor
    .getByRole('region', { name: 'Annotation vocabulary', exact: true })
    .getByRole('button', { name: /Textual changes/ })
    .click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Annotation vocabulary', exact: true });

  await dialog.getByRole('button', { name: 'Create: unclearReading', exact: true }).click();

  await expect(dialog.getByRole('button', { name: 'Added: unclearReading', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await editor.getByRole('button', { name: 'unclearReading', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).toHaveValue('unclearReading');
  await expect(editor.getByRole('textbox', { name: 'Property name', exact: true })).toHaveCount(2);
  await expect(editor.getByRole('textbox', { name: 'Property name', exact: true }).nth(0)).toHaveValue('reason');
  await expect(editor.getByRole('textbox', { name: 'Property name', exact: true }).nth(1)).toHaveValue('certainty');
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await expectSaved(page);
  await page.reload();
  const reopened: Locator = await openNode(page, 'Annotation');

  await reopened.getByRole('button', { name: 'Annotations', exact: true }).click();
  await reopened.getByRole('button', { name: 'unclearReading', exact: true }).click();

  await expect(reopened.getByRole('textbox', { name: 'Property name', exact: true })).toHaveCount(2);
  await expect(reopened.getByRole('textbox', { name: 'Property name', exact: true }).nth(0)).toHaveValue('reason');
  await expect(reopened.getByRole('textbox', { name: 'Property name', exact: true }).nth(1)).toHaveValue('certainty');
});

test('keeps the selected annotation when switching editor tabs', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor.getByRole('button', { name: 'paragraph', exact: true }).click();
  await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).toHaveValue('paragraph');

  for (const section of ['Properties', 'Relationships']) {
    await editor.getByRole('button', { name: section, exact: true }).click();
    await editor.getByRole('button', { name: 'Annotations', exact: true }).click();

    await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).toHaveValue('paragraph');
  }
});

test('keeps annotation selection through several back and forward steps', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor.getByRole('button', { name: 'paragraph', exact: true }).click();
  await editor
    .getByRole('region', { name: /^Annotates\b/ })
    .getByRole('button', { name: 'Text', exact: true })
    .click();
  await expect(editor.getByRole('button', { name: 'Rename node' })).toHaveText('Text');
  await editor.getByRole('button', { name: 'Relationships', exact: true }).click();
  await editor.locator('nori-relationship-row').getByRole('button', { name: 'Letter', exact: true }).click();
  await expect(editor.getByRole('button', { name: 'Rename node' })).toHaveText('Letter');
  await editor.getByRole('button', { name: 'Back to Text', exact: true }).click();
  await editor.getByRole('button', { name: 'Back to Annotation', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).toHaveValue('paragraph');
  await editor.getByRole('button', { name: 'Forward to Text', exact: true }).click();
  await expect(editor.getByRole('button', { name: 'Relationships', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await editor.getByRole('button', { name: 'Forward to Letter', exact: true }).click();
  await editor.getByRole('button', { name: 'Back to Text', exact: true }).click();
  await editor.getByRole('button', { name: 'Back to Annotation', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).toHaveValue('paragraph');
});

test('keeps suggestion labels within their cards at narrower editor widths', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Letter');
  const suggestions: Locator = editor.locator('nori-property-suggestions');

  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const cards: Locator = suggestions.locator('[data-suggestion-id]');

    await expect.poll(async (): Promise<number> => cards.count()).toBeLessThan(4);
    const card: Locator = cards.first();

    await expect(card).toBeVisible();
    await card.hover();

    await expect
      .poll(async (): Promise<boolean> =>
        card.evaluate((element: HTMLElement): boolean => {
          const labels: HTMLSpanElement[] = [...element.querySelectorAll<HTMLSpanElement>('span span')];

          return labels.length === 2 && labels.every((label: HTMLSpanElement): boolean => label.scrollWidth <= label.clientWidth);
        }),
      )
      .toBe(true);
  }
});
