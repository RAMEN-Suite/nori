import { readFile } from 'node:fs/promises';

import { type Download, type Locator, type Page, type Worker } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample, expectSaved } from '../support/workspace';

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
});

test('connects two nodes with the graph keyboard controls and keeps the edge after reload', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const graph: Locator = page.getByRole('region', { name: 'Model graph', exact: true });
  const edge: Locator = graph.getByRole('button', { name: 'Select PART_OF from Text to Corpus', exact: true });

  await expect(edge).toHaveCount(0);
  await page.getByRole('button', { name: 'Draw relationship', exact: true }).click();
  await graph.getByRole('button', { name: 'Text, Content', exact: true }).press('Enter');
  await graph.getByRole('button', { name: 'Corpus, Collection', exact: true }).press('Enter');

  await expect(page.getByRole('button', { name: 'Undo change', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Select', exact: true }).click();

  await expect(edge).toBeVisible();
  await page.reload();

  await expect(edge).toBeVisible();
});

test(
  'loads the layout worker from the web base path and rearranges the graph',
  { tag: '@smoke' },
  async ({ page }: { page: Page }): Promise<void> => {
    const graph: Locator = page.getByRole('region', { name: 'Model graph', exact: true });
    const node: Locator = graph
      .locator('g.node')
      .filter({ has: page.getByRole('button', { name: 'Letter, Collection', exact: true }) });
    const before: string | null = await node.getAttribute('transform');
    const started: Promise<Worker> = page.waitForEvent('worker');

    expect(before).toBeTruthy();
    await page.getByRole('button', { name: 'Reset layout', exact: true }).click();
    const worker: Worker = await started;

    expect(new URL(worker.url()).pathname).toContain(new URL(page.url()).pathname);
    await expect(node).not.toHaveAttribute('transform', before ?? '');
    await expect(graph.getByRole('button', { name: 'Select PART_OF from Letter to Corpus', exact: true })).toBeVisible();
  },
);

test(
  'keeps canvas renaming centred on the node, supports Escape and persists a saved name',
  { tag: '@smoke' },
  async ({ page }: { page: Page }): Promise<void> => {
    const graph: Locator = page.getByRole('region', { name: 'Model graph', exact: true });
    const node: Locator = graph.getByRole('button', { name: 'Person, Entity', exact: true });
    const name: Locator = graph.getByRole('textbox', { name: 'Node name', exact: true });

    await node.dblclick();
    await expect(name).toHaveValue('Person');
    const centre: number = await node.evaluate((element: Element): number => {
      const bounds: DOMRect = element.getBoundingClientRect();

      return bounds.left + bounds.width / 2;
    });

    await expect
      .poll((): Promise<number> =>
        name.evaluate((element: HTMLElement, centre: number): number => {
          const bounds: DOMRect = element.getBoundingClientRect();

          return Math.abs(bounds.left + bounds.width / 2 - centre);
        }, centre),
      )
      .toBeLessThan(2);
    await name.fill('UnsavedName');
    await name.press('Escape');

    await expect(name).toHaveCount(0);
    await expect(node).toBeVisible();
    await node.dblclick();
    await name.fill('Agent');
    await name.press('Enter');

    await expect(name).toHaveCount(0);
    await expectSaved(page);
    await page.reload();

    await expect(graph.getByRole('button', { name: 'Agent, Entity', exact: true })).toBeVisible();
  },
);

test('erases a relationship after confirmation and restores it with Undo', async ({ page }: { page: Page }): Promise<void> => {
  const graph: Locator = page.getByRole('region', { name: 'Model graph', exact: true });
  const person: Locator = graph.getByRole('button', { name: 'Select REFERS_TO from Annotation to Person', exact: true });
  const place: Locator = graph.getByRole('button', { name: 'Select REFERS_TO from Annotation to Place', exact: true });

  await page.getByRole('button', { name: 'Remove nodes & relationships', exact: true }).click();
  // Erase targets share the relationship type name; the confirmation identifies the chosen endpoints.
  await graph.getByRole('button', { name: 'Remove REFERS_TO', exact: true }).first().press('Enter');
  const dialog: Locator = page.getByRole('dialog', { name: 'Remove relationship?', exact: true });

  await expect(dialog).toContainText('Remove REFERS_TO from Annotation to Person?');
  await dialog.getByRole('button', { name: 'Remove relationship', exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await expect(graph.getByRole('button', { name: 'Remove REFERS_TO', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Select', exact: true }).click();

  await expect(person).toHaveCount(0);
  await expect(place).toBeVisible();
  await page.getByRole('button', { name: 'Undo change', exact: true }).click();

  await expect(person).toBeVisible();
  await expect(place).toBeVisible();
  // History offers Redo only after the restored model is saved.
  await expect(page.getByRole('button', { name: 'Redo change', exact: true })).toBeEnabled();
  await page.reload();

  await expect(person).toBeVisible();
});

/** Counts node controls whose bounds leave the visible graph surface. */
async function nodesOutsideCanvas(graph: Locator): Promise<number> {
  return graph.evaluate((surface: HTMLElement): number => {
    const bounds: DOMRect = surface.getBoundingClientRect();

    return [...surface.querySelectorAll('g.node [role="button"]')].filter((node: Element): boolean => {
      const box: DOMRect = node.getBoundingClientRect();

      return box.left < bounds.left || box.top < bounds.top || box.right > bounds.right || box.bottom > bounds.bottom;
    }).length;
  });
}

async function zoomIntoCanvas(page: Page, graph: Locator): Promise<void> {
  const bounds: { x: number; y: number; width: number; height: number } | null = await graph.boundingBox();

  if (!bounds) throw new Error('The graph surface is not rendered.');

  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.wheel(0, -2000);
  await expect.poll((): Promise<number> => nodesOutsideCanvas(graph)).toBeGreaterThan(0);
}

test('brings every node back into the canvas with Fit to screen and Reset layout', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const graph: Locator = page.getByRole('region', { name: 'Model graph', exact: true });

  await expect(graph.getByRole('button', { name: 'Person, Entity', exact: true })).toBeVisible();
  await expect.poll((): Promise<number> => nodesOutsideCanvas(graph)).toBe(0);
  await zoomIntoCanvas(page, graph);
  await page.getByRole('button', { name: 'Fit to screen', exact: true }).click();

  await expect.poll((): Promise<number> => nodesOutsideCanvas(graph)).toBe(0);
  await zoomIntoCanvas(page, graph);
  await page.getByRole('button', { name: 'Reset layout', exact: true }).click();

  await expect.poll((): Promise<number> => nodesOutsideCanvas(graph)).toBe(0);
});

test('downloads the canvas as non-empty SVG and PNG files named after the level', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  // Native save pickers are outside Playwright; exercise the browser download path.
  await page.evaluate((): void => {
    Reflect.deleteProperty(window, 'showSaveFilePicker');
  });

  for (const format of [
    { item: 'SVG', file: 'correspondence.svg', signature: Buffer.from('<svg') },
    { item: 'PNG', file: 'correspondence.png', signature: Buffer.from([0x89, 0x50, 0x4e, 0x47]) },
  ]) {
    await page.getByRole('button', { name: 'Export as image', exact: true }).click();
    const pending: Promise<Download> = page.waitForEvent('download');

    await page.getByRole('menuitem', { name: format.item, exact: true }).click();
    const download: Download = await pending;
    const content: Buffer = await readFile(await download.path());

    expect(download.suggestedFilename()).toBe(format.file);

    expect(content.subarray(0, format.signature.length)).toEqual(format.signature);
    expect(content.length).toBeGreaterThan(1000);
  }
});

test('keeps chosen and shuffled node colours after reload', async ({ page }: { page: Page }): Promise<void> => {
  const dialog: Locator = page.getByRole('dialog', { name: 'Adjust node colours', exact: true });
  const colours: Locator = dialog.getByRole('button', { name: /^Colour for / });

  await page.getByRole('button', { name: 'Node colours', exact: true }).click();
  await dialog.getByRole('button', { name: 'Colour for Entity', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Colour for Entity', exact: true })
    .getByRole('button', { name: '#f4a2d1', exact: true })
    .click();

  await expect(dialog.getByRole('button', { name: 'Colour for Entity', exact: true })).toContainText('#f4a2d1');
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Node colours', exact: true }).click();

  await expect(dialog.getByRole('button', { name: 'Colour for Entity', exact: true })).toContainText('#f4a2d1');
  await expect(colours).not.toHaveCount(0);
  const before: readonly string[] = await colours.allTextContents();

  await dialog.getByRole('button', { name: 'Shuffle palette', exact: true }).click();

  await expect(colours).not.toHaveText([...before]);
  const shuffled: readonly string[] = await colours.allTextContents();

  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Node colours', exact: true }).click();

  await expect(colours).toHaveText([...shuffled]);
});
