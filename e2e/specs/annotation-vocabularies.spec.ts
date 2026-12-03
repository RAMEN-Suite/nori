import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, openNode } from '../support/workspace';
import { expectNeutralHover } from '../support/hover';

async function openVocabulary(page: Page): Promise<{ editor: Locator; dialog: Locator }> {
  await createExample(page);
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await editor.getByRole('button', { name: 'Text structure Paragraphs & sections', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Annotation vocabulary', exact: true });

  await expect(dialog.getByRole('list', { name: 'Text structure', exact: true })).toBeVisible();

  return { editor, dialog };
}

test('finds and adds an annotation from another vocabulary category', async ({ page }: { page: Page }): Promise<void> => {
  const { editor, dialog }: { editor: Locator; dialog: Locator } = await openVocabulary(page);

  await expect(dialog.getByRole('button', { name: 'Create: watermark', exact: true })).toHaveCount(0);
  await dialog.getByRole('searchbox', { name: 'Find an annotation type…', exact: true }).fill('watermark');
  const results: Locator = dialog.getByRole('list', { name: 'Search results', exact: true });
  const watermark: Locator = results.getByRole('button', { name: 'Create: watermark', exact: true });

  await expect(watermark).toBeVisible();
  await expect(watermark).toContainText('Images & scans');
  await watermark.click();
  await expect(results.getByRole('button', { name: 'Added: watermark', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'watermark', exact: true })).toBeVisible();
});

test('keeps global search across categories and restores category contents when cleared', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const { dialog }: { editor: Locator; dialog: Locator } = await openVocabulary(page);
  const search: Locator = dialog.getByRole('searchbox', { name: 'Find an annotation type…', exact: true });

  await expect(dialog.getByRole('button', { name: 'Text structure', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await search.fill('watermark');
  await expect(dialog.locator('nav button[aria-pressed="true"]')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Create: watermark', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Correspondence', exact: true }).click();

  await expect(search).toHaveValue('watermark');
  await expect(dialog.locator('nav button[aria-pressed="true"]')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Create: watermark', exact: true })).toBeVisible();
  await search.fill('no-such-annotation');
  await expect(dialog.getByRole('status')).toContainText('No matching annotation types.');
  await expect(dialog.getByRole('status')).toHaveCSS('align-items', 'center');
  await expect(dialog.getByRole('status')).toHaveCSS('text-align', 'center');
  await expect(dialog.getByRole('status').locator('svg[lucideTags]')).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'Search results', exact: true })).toHaveCount(0);
  await search.clear();

  await expect(dialog.getByRole('button', { name: 'Correspondence', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('list', { name: 'Correspondence', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Create: watermark', exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Added: sent', exact: true })).toBeVisible();
});

test('shares the neutral hover across suggestion cards, vocabulary cards and annotation entries in every theme', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await createExample(page);
  const editor: Locator = await openNode(page, 'Annotation');
  const themes: readonly string[] = [
    'sushi',
    'sushi-dark',
    'nori-latte',
    'nori-catppuccin',
    'nori-github-light',
    'nori-github-dark',
  ];

  for (const theme of themes) {
    await page
      .locator('html')
      .evaluate((element: HTMLElement, value: string): void => element.setAttribute('data-theme', value), theme);
    await expectNeutralHover(editor.locator('[data-suggestion-id]').first());
    await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
    const category: Locator = editor.locator('[data-vocabulary-category]').first();

    await expectNeutralHover(category);
    await category.click();
    const dialog: Locator = page.getByRole('dialog', { name: 'Annotation vocabulary', exact: true });

    await expectNeutralHover(dialog.locator('.vocabulary-choice:not([aria-disabled="true"])').first());
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await editor.getByRole('button', { name: 'Properties', exact: true }).click();
  }
});
