import { expect, type Locator, type Page } from '@playwright/test';

/** Creates a fresh correspondence project through the same form users fill in. */
export async function createExample(page: Page): Promise<void> {
  await page.addInitScript((): void => {
    localStorage.setItem('application', JSON.stringify({ theme: 'light', language: 'en', animations: false }));
  });
  await page.goto('./#/start');
  await page.getByRole('textbox', { name: 'Project name' }).fill('Correspondence review');
  await page.getByRole('checkbox', { name: 'Start with a correspondence example' }).check();
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Project tools' })).toBeVisible();
}

/** Opens a node from the refinements list, then its editing surface. */
export async function openNode(page: Page, name: string): Promise<Locator> {
  await page
    .getByRole('region', { name: 'Refinements', exact: true })
    .getByRole('list')
    .getByRole('button', { name, exact: true })
    .click();
  await page.getByRole('button', { name: 'Edit node', exact: true }).filter({ hasText: 'Edit node' }).click();
  const editor: Locator = page.getByRole('region', { name: 'Node details' });
  await expect(editor).toBeVisible();
  return editor;
}
