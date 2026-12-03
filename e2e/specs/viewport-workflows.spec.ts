import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { configureApp, createExample, openNode } from '../support/workspace';

test.describe('touch-only devices', (): void => {
  test.use({ hasTouch: true });

  test(
    'blocks mobile input in portrait and landscape regardless of screen size',
    { tag: '@smoke' },
    async ({ page }: { page: Page }): Promise<void> => {
      await page.setViewportSize({ width: 390, height: 844 });
      await configureApp(page, { language: 'en', animations: false });
      await page.goto('./#/start');
      expect(await page.evaluate((): boolean => matchMedia('(hover: none) and (pointer: coarse)').matches)).toBe(true);
      const notice: Locator = page.getByRole('heading', { name: 'Use Nori on a computer' });

      await expect(notice).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Project name' })).not.toBeVisible();

      await page.setViewportSize({ width: 844, height: 390 });
      await expect(notice).toBeVisible();

      await page.setViewportSize({ width: 1440, height: 1000 });
      await expect(notice).toBeVisible();
    },
  );
});

test(
  'keeps a smaller laptop window usable with its open editor and popover',
  { tag: '@smoke' },
  async ({ page }: { page: Page }): Promise<void> => {
    await createExample(page);
    const editor: Locator = await openNode(page, 'Annotation');

    await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
    await editor.getByRole('button', { name: 'paragraph', exact: true }).click();
    const name: Locator = editor.getByRole('textbox', { name: 'Annotation type', exact: true });

    await name.fill('paragraphDraft');
    await editor
      .getByRole('region', { name: /^Annotates\b/ })
      .getByRole('button', { name: 'Edit targets', exact: true })
      .click();
    const picker: Locator = page.getByRole('dialog', { name: 'Edit targets', exact: true });

    await expect(picker).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 600 });
    await expect(page.getByRole('heading', { name: 'Use Nori on a computer' })).not.toBeVisible();
    await expect(picker).toBeVisible();
    await expect(editor).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(picker).not.toBeVisible();
    await name.fill('smallWindowDraft');
    await page.setViewportSize({ width: 1440, height: 1000 });

    await expect(name).toHaveValue('smallWindowDraft');
  },
);
