import { type Locator, type Page } from '@playwright/test';
import { RamenModel, type AnnotationShape, type RamenFile } from '@ramen-suite/core/ramen';

import { createCorrespondenceModel } from '../../editor/src/app/examples/correspondence';
import { expect, test } from '../support/console-guard';

function invalidAnnotations(duplicate: boolean): RamenFile {
  const file: RamenFile = RamenModel.load(createCorrespondenceModel()).export();

  return {
    ...file,
    annotations: file.annotations.map((shape: RamenFile['annotations'][number]): RamenFile['annotations'][number] => {
      if (duplicate) return shape.type === 'received' ? { ...shape, type: 'sent' } : shape;

      if (shape.type !== 'sent') return shape;

      const bounds: { lowerBound: number; upperBound: number } = { lowerBound: 3, upperBound: 1 };

      return {
        ...shape,
        properties: shape.properties.map(
          (property: AnnotationShape['properties'][number]): AnnotationShape['properties'][number] => ({ ...property, bounds }),
        ),
        relations: shape.relations.map((rule: AnnotationShape['relations'][number]): AnnotationShape['relations'][number] => ({
          ...rule,
          bounds,
        })),
      };
    }),
  };
}

async function openInvalidAnnotation(page: Page, duplicate: boolean): Promise<Locator> {
  await page.addInitScript((): void => {
    localStorage.setItem('nori.application', JSON.stringify({ theme: 'light', language: 'en', animations: false }));
  });
  await page.goto('./#/');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'annotation-issues.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(invalidAnnotations(duplicate))),
  });
  await page.getByRole('button', { name: 'Model validation', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });

  await dialog.locator('.issue-row').first().click();
  await dialog.getByRole('complementary', { name: 'Issue details' }).getByRole('button', { name: 'sent', exact: true }).click();

  return page.getByRole('region', { name: 'Node details', exact: true });
}

test('marks an imported duplicate annotation at its name and clears the error after repair', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openInvalidAnnotation(page, true);
  const name: Locator = editor.getByRole('textbox', { name: 'Annotation type', exact: true });

  await expect(name).toHaveValue('sent');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(editor.locator('#annotation-name-error')).toContainText('already used');
  await expect(editor.locator('.has-annotation-error')).toHaveCount(1);
  await name.fill('received');
  await name.press('Tab');

  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
  await expect(editor.locator('#annotation-name-error')).toHaveCount(0);
  await expect(editor.locator('.has-annotation-error')).toHaveCount(0);
});

test('shows imported property and rule errors in their sections without blaming the type name', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openInvalidAnnotation(page, false);

  await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).not.toHaveAttribute('aria-invalid', 'true');
  await expect(editor.locator('.annotation-section-error')).toHaveCount(2);
  await expect(editor.locator('.annotation-section-error').first()).not.toBeEmpty();
  await expect(editor.locator('.annotation-section-error').last()).not.toBeEmpty();
  await expect(editor.locator('.has-annotation-error')).toHaveCount(1);
});
