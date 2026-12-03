import { resolve } from 'node:path';

import { type Locator, type Page } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { chooseProjectFile, configureApp, createProject } from '../support/workspace';

async function importExample(page: Page, file: string, animations: boolean = false): Promise<void> {
  await configureApp(page, { animations });
  await chooseProjectFile(page, resolve(`testing/fixtures/${file}`));
  await expect(page.getByRole('navigation', { name: 'Project tools' })).toBeVisible();
  await page.getByRole('button', { name: 'Model validation', exact: true }).click();
}

async function expectMatchingChips(details: Locator): Promise<void> {
  const chipLayout: { heights: readonly number[]; fixedNodeWidth: boolean } = await details
    .locator('nori-finding-location')
    .evaluate((element: HTMLElement): { heights: readonly number[]; fixedNodeWidth: boolean } => {
      const chips: HTMLElement[] = Array.from(element.querySelectorAll<HTMLElement>('.nori-refinement-chip'));
      const node: HTMLElement | null = element.querySelector('.node-chip');

      return {
        heights: chips.map((chip: HTMLElement): number => chip.getBoundingClientRect().height),
        fixedNodeWidth: node?.getBoundingClientRect().width === 160,
      };
    });

  expect(chipLayout.heights).toHaveLength(2);
  expect(chipLayout.heights[0]).toBe(chipLayout.heights[1]);
  expect(chipLayout.fixedNodeWidth).toBe(false);
}

test('shows a valid model without a redundant zero-issues count', async ({ page }: { page: Page }): Promise<void> => {
  await createProject(page, 'Valid model');
  await page.getByRole('button', { name: 'Model validation', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });

  await expect(dialog).toContainText('Model is valid');
  await expect(dialog).not.toContainText('0 issues');
});

test('imports the ABBW repair example and opens the affected data type', async ({ page }: { page: Page }): Promise<void> => {
  await importExample(page, 'abbw-validation-issues.json');
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });
  const list: Locator = dialog.getByRole('region', { name: 'Issues', exact: true });

  await expect(list.getByRole('button')).toHaveCount(6);
  await list.getByRole('button', { name: /Built-in type name/ }).click();
  await dialog.getByRole('complementary', { name: 'Issue details' }).getByRole('button', { name: 'String', exact: true }).click();

  await expect(
    page.getByRole('dialog', { name: 'Data type settings', exact: true }).getByRole('textbox', { name: /^Type name\b/ }),
  ).toHaveValue('String');
});

test('keeps issue rows symmetrically inset without widening the scroll area', async ({ page }: { page: Page }): Promise<void> => {
  await importExample(page, 'abbw-validation-issues.json');
  const list: Locator = page
    .getByRole('dialog', { name: 'Model validation', exact: true })
    .getByRole('region', { name: 'Issues', exact: true });

  const layout: { edgeGap: number; leftGap: number; rightGap: number; horizontalOverflow: boolean } = await list.evaluate(
    (element: HTMLElement): { edgeGap: number; leftGap: number; rightGap: number; horizontalOverflow: boolean } => {
      const frame: HTMLElement | null = element.closest('.issue-list-frame');
      const row: HTMLButtonElement | null = element.querySelector('button');

      if (!frame || !row) throw new Error('Missing issue list layout.');

      return {
        edgeGap: frame.getBoundingClientRect().right - element.getBoundingClientRect().right,
        leftGap: row.getBoundingClientRect().left - element.getBoundingClientRect().left - element.clientLeft,
        rightGap:
          element.getBoundingClientRect().left + element.clientLeft + element.clientWidth - row.getBoundingClientRect().right,
        horizontalOverflow: element.scrollWidth > element.clientWidth,
      };
    },
  );

  expect(layout.edgeGap).toBeLessThanOrEqual(1);
  expect(layout.leftGap).toBeGreaterThan(0);
  expect(Math.abs(layout.leftGap - layout.rightGap)).toBeLessThanOrEqual(0.5);
  expect(layout.horizontalOverflow).toBe(false);
});

test('explains model issues and remembers the selection after jumping to a property', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await importExample(page, 'validation-core-issues.json');
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });
  const list: Locator = dialog.getByRole('region', { name: 'Issues', exact: true });

  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('list', { name: 'Model levels', exact: true }).getByRole('button', { name: 'RAMEN', exact: true }).click();
  await page.getByRole('button', { name: 'Model validation', exact: true }).click();

  await expect(list.getByRole('button', { name: /Duplicate property name/ })).toBeVisible();
  await expect(dialog.getByRole('complementary', { name: 'Issue details' })).toHaveCount(0);
  await list.getByRole('button', { name: /Duplicate property name/ }).click();
  const details: Locator = dialog.getByRole('complementary', { name: 'Issue details' });

  await expect(details.getByRole('button', { name: 'Text', exact: true })).toBeVisible();
  await expect(details.getByRole('button', { name: 'text', exact: true })).toBeVisible();
  await expect(details).toContainText('Rename or remove one of the properties.');
  await expect(details.getByRole('button', { name: 'text', exact: true })).toHaveText('text');
  await expect(details.getByRole('button', { name: 'text', exact: true }).locator('svg')).toHaveCount(1);
  await expectMatchingChips(details);
  await details.getByRole('button', { name: 'text', exact: true }).click();
  const editor: Locator = page.getByRole('region', { name: 'Node details' });

  await expect(editor).toBeVisible();
  await expect(editor.getByRole('textbox', { name: /^Property name: text\b/ }).last()).toBeFocused();
  await editor.getByRole('button', { name: 'Model validation', exact: true }).click();

  await expect(details.getByRole('button', { name: 'Text', exact: true })).toBeVisible();
  await expect(details.getByRole('button', { name: 'text', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await editor
    .getByRole('textbox', { name: /^Property name: text\b/ })
    .last()
    .fill('transcription');
  await editor.getByRole('textbox', { name: /^Property name: language\b/ }).focus();
  await editor.getByRole('button', { name: 'Model validation', exact: true }).click();

  await expect(list.getByRole('button', { name: /Duplicate property name/ })).toHaveCount(0);
  await expect(list.getByRole('button', { name: /Invalid property limits/ })).toBeVisible();
});

test('opens the affected custom data type instead of its built-in namesake', async ({ page }: { page: Page }): Promise<void> => {
  await importExample(page, 'validation-core-issues.json');
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });

  await dialog.getByRole('button', { name: /Built-in type name/ }).click();
  await expect(dialog.getByRole('button', { name: 'String', exact: true })).toHaveText('String');
  await expect(dialog.getByRole('button', { name: 'String', exact: true }).locator('svg')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'String', exact: true }).click();
  const types: Locator = page.getByRole('dialog', { name: 'Data type settings', exact: true });

  await expect(types).toBeVisible();
  await expect(types.getByRole('textbox', { name: /^Type name\b/ })).toHaveValue('String');
  await expect(types.getByRole('textbox', { name: /^Type name\b/ })).toBeEditable();
});

test('opens the affected annotation type from a RAMEN finding', async ({ page }: { page: Page }): Promise<void> => {
  await importExample(page, 'validation-annotation-issues.json');
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });

  await dialog
    .getByRole('button', { name: /Invalid annotation limits/ })
    .first()
    .click();
  await dialog.getByRole('button', { name: 'sent', exact: true }).click();
  const editor: Locator = page.getByRole('region', { name: 'Node details' });

  await expect(editor).toBeVisible();
  await expect(editor.getByRole('textbox', { name: 'Annotation type', exact: true })).toHaveValue('sent');
});

test('opens the relationship row for invalid endpoint bounds', async ({ page }: { page: Page }): Promise<void> => {
  await importExample(page, 'validation-core-issues.json');
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });

  await dialog
    .getByRole('button', { name: /Invalid relationship limits/ })
    .first()
    .click();
  await dialog.getByRole('button', { name: 'PART_OF', exact: true }).click();
  const editor: Locator = page.getByRole('region', { name: 'Node details' });

  await expect(editor.getByRole('button', { name: 'Relationships', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.getByRole('button', { name: 'Corpus', exact: true })).toBeVisible();
});

test('closes issue details without moving the close button or losing the selected issue', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await importExample(page, 'validation-core-issues.json', true);
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });
  const issue: Locator = dialog.getByRole('region', { name: 'Issues', exact: true }).getByRole('button').first();

  await issue.click();
  const details: Locator = dialog.getByRole('complementary', { name: 'Issue details' });
  const close: Locator = details.getByRole('button', { name: 'Close issue details', exact: true });

  await close.hover();
  const top: number = await close.evaluate((element: HTMLElement): number => element.getBoundingClientRect().top);
  const dialogTop: number = await dialog.evaluate((element: HTMLElement): number => element.getBoundingClientRect().top);

  await page.mouse.down();
  const pressedTop: number = await close.evaluate((element: HTMLElement): number => element.getBoundingClientRect().top);

  expect(Math.abs(pressedTop - top)).toBeLessThan(1);
  await page.mouse.up();

  await expect(details).toHaveCount(0);
  await expect(issue).toBeFocused();
  await expect
    .poll(async (): Promise<number> =>
      Math.abs((await dialog.evaluate((element: HTMLElement): number => element.getBoundingClientRect().top)) - dialogTop),
    )
    .toBeLessThan(1);
});

test(
  'Escape closes issue details before closing model validation',
  { tag: '@smoke' },
  async ({ page }: { page: Page }): Promise<void> => {
    await importExample(page, 'validation-core-issues.json');
    const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });
    const issue: Locator = dialog.getByRole('region', { name: 'Issues', exact: true }).getByRole('button').first();

    await issue.click();
    const details: Locator = dialog.getByRole('complementary', { name: 'Issue details' });

    await expect(details).toBeVisible();
    await details.getByRole('button', { name: 'Close issue details', exact: true }).focus();
    await page.keyboard.press('Escape');

    await expect(details).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(issue).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(dialog).toHaveCount(0);
  },
);

test('shows relationship errors inline until corrected and restores them with Undo', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await importExample(page, 'validation-core-issues.json');
  const dialog: Locator = page.getByRole('dialog', { name: 'Model validation', exact: true });

  await dialog
    .getByRole('region', { name: 'Issues', exact: true })
    .getByRole('button', { name: /Invalid relationship limits/ })
    .first()
    .click();
  await dialog
    .getByRole('complementary', { name: 'Issue details' })
    .getByRole('button', { name: 'PART_OF', exact: true })
    .click();
  const editor: Locator = page.getByRole('region', { name: 'Node details', exact: true });
  const row: Locator = editor.locator('nori-relationship-row').filter({ has: page.getByRole('alert') });

  await expect(row).toHaveCount(1);
  await expect(row.getByRole('alert')).toContainText('The relationship limits conflict');
  await row.locator('nori-relation-cardinality button').last().click();
  await page
    .locator('nori-cardinality-options')
    .getByRole('button', { name: /^Required/ })
    .click();

  await expect(editor.locator('nori-relationship-row').getByRole('alert')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Undo change', exact: true }).click();
  await page.getByRole('button', { name: 'Model validation', exact: true }).click();
  await dialog
    .getByRole('region', { name: 'Issues', exact: true })
    .getByRole('button', { name: /Invalid relationship limits/ })
    .first()
    .click();
  await dialog
    .getByRole('complementary', { name: 'Issue details' })
    .getByRole('button', { name: 'PART_OF', exact: true })
    .click();

  await expect(editor.locator('nori-relationship-row').getByRole('alert')).toHaveCount(1);
});
