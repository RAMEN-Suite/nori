import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, openNode } from '../support/workspace';

test('blocks small screens on entry and restores access at the desktop boundary', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((): void => {
    localStorage.setItem('nori.application', JSON.stringify({ theme: 'light', language: 'en', animations: false }));
  });
  await page.goto('./#/start');
  const notice: Locator = page.getByRole('heading', { name: 'Nori needs a larger screen' });

  await expect(notice).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Project name' })).not.toBeVisible();
  await page.setViewportSize({ width: 1279, height: 900 });
  await expect(notice).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(notice).not.toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Project name' })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 719 });
  await expect(notice).toBeVisible();
});

test('preserves the open editor and popover while blocking shortcuts in a small window', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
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
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(page.getByRole('heading', { name: 'Nori needs a larger screen' })).toBeVisible();
  await expect(picker).not.toBeVisible();
  await expect(editor).not.toBeVisible();

  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await page.setViewportSize({ width: 1440, height: 1000 });

  await expect(picker).toBeVisible();
  await expect(name).toHaveValue('paragraphDraft');
});
