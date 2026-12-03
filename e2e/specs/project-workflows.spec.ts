import { readFile } from 'node:fs/promises';

import { type Download, type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, createProject } from '../support/workspace';

async function exportModel(page: Page): Promise<Buffer> {
  const pending: Promise<Download> = page.waitForEvent('download');

  await page.getByRole('button', { name: 'Export model', exact: true }).click();
  const download: Download = await pending;
  const path: string | null = await download.path();

  if (!path) throw new Error('The model download did not produce a file.');

  return readFile(path);
}

test('keeps an empty project in the open list after reload', async ({ page }: { page: Page }): Promise<void> => {
  await createProject(page, 'Empty edition');

  await expect(page.getByRole('region', { name: 'Refinements', exact: true }).getByRole('listitem')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Model levels', exact: true }).getByRole('listitem')).toHaveCount(2);
  await expect(
    page.getByRole('list', { name: 'Model levels', exact: true }).getByRole('button', { name: 'RAMEN', exact: true }),
  ).toBeVisible();
  await page.reload();

  await expect(page.getByRole('navigation', { name: 'Project tools' })).toBeVisible();
  await page.goto('./#/open');

  await expect(page.getByRole('button', { name: 'Open Empty edition', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Open Empty edition', exact: true }).click();

  await expect(page.getByRole('navigation', { name: 'Project tools' })).toBeVisible();
});

test('creates all six correspondence example nodes', async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
  const refinements: Locator = page.getByRole('region', { name: 'Refinements', exact: true });

  for (const name of ['Corpus', 'Letter', 'Text', 'Person', 'Place', 'Annotation']) {
    await expect(refinements.getByRole('list').getByRole('button', { name, exact: true })).toBeVisible();
  }
});

test('preserves the complete model through JSON download and import', async ({ page }: { page: Page }): Promise<void> => {
  // Native save pickers are outside Playwright; exercise the real browser download path.
  await page.addInitScript((): void => {
    Reflect.deleteProperty(window, 'showSaveFilePicker');
  });
  await createExample(page);
  const original: Buffer = await exportModel(page);
  const model: unknown = JSON.parse(original.toString());

  expect(model).toBeTruthy();
  await page.goto('./#/');
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'edition.json', mimeType: 'application/json', buffer: original });

  await expect(page.getByRole('navigation', { name: 'Project tools' })).toBeVisible();
  await page.reload();
  const imported: Buffer = await exportModel(page);

  expect(JSON.parse(imported.toString()) as unknown).toEqual(model);
});

for (const file of [
  { name: 'malformed.json', content: '{', error: 'The model could not be imported.' },
  { name: 'foreign.json', content: '{"foreign":true}', error: 'This file cannot be opened' },
]) {
  test(`rejects ${file.name} without creating a project`, async ({ page }: { page: Page }): Promise<void> => {
    await createExample(page);
    await page.goto('./#/open');
    const projects: Locator = page
      .getByRole('list', { name: 'Saved projects', exact: true })
      .getByRole('button', { name: /^Open / });

    await expect(projects).toHaveCount(1);
    await page.goto('./#/');
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: file.name, mimeType: 'application/json', buffer: Buffer.from(file.content) });

    await expect(page.getByRole('alert')).toContainText(file.error);
    await page.goto('./#/open');

    await expect(projects).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Open Correspondence review', exact: true })).toBeVisible();
  });
}

test('explains a rejected project file in the selected language without raw technical messages', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await page.addInitScript((): void =>
    localStorage.setItem('nori.application', JSON.stringify({ theme: 'light', language: 'de', animations: false })),
  );
  await page.goto('./#/');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'foreign.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"foreign":true}'),
  });

  await expect(page.getByRole('alert')).toContainText('Wähle eine aus RAMEN exportierte JSON-Datei.');
  await expect(page.getByRole('alert')).not.toContainText('home.fileErrors');
});
