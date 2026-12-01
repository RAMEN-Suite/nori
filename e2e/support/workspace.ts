import { expect, type Locator, type Page } from '@playwright/test';

export async function createProject(page: Page, name: string, example: boolean = false): Promise<void> {
  await page.addInitScript((): void => {
    if (!localStorage.getItem('nori.application'))
      localStorage.setItem('nori.application', JSON.stringify({ theme: 'light', language: 'en', animations: false }));
  });
  await page.goto('./#/start');
  await page.getByRole('textbox', { name: 'Project name' }).fill(name);

  if (example) await page.getByRole('checkbox', { name: 'Start with a correspondence example' }).check();

  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Project tools' })).toBeVisible();
}

export async function createExample(page: Page): Promise<void> {
  await createProject(page, 'Correspondence review', true);
}

export async function openNode(page: Page, name: string): Promise<Locator> {
  await page
    .getByRole('region', { name: 'Refinements', exact: true })
    .getByRole('list')
    .getByRole('button', { name, exact: true })
    .click();
  await page.getByRole('button', { name: 'Edit node', exact: true }).filter({ hasText: 'Edit node' }).click();
  const editor: Locator = page.getByRole('region', { name: 'Node details' });

  await expect(editor).toBeVisible();
  await expect(editor).toHaveAttribute('aria-busy', 'false');

  return editor;
}
