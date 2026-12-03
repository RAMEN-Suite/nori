import { type Locator, type Page, type Worker } from '@playwright/test';

import { expect, test } from '../support/console-guard';
import { createExample } from '../support/workspace';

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

test('loads the layout worker from the web base path and rearranges the graph', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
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
});

test('keeps canvas renaming centred on the node, supports Escape and persists a saved name', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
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
  await page.reload();

  await expect(graph.getByRole('button', { name: 'Agent, Entity', exact: true })).toBeVisible();
});
