import { type Locator } from '@playwright/test';

import { expect } from './console-guard';

/** Neutral actions keep secondary content readable on Sushi's shared hover surface. */
export async function expectNeutralHover(control: Locator): Promise<void> {
  await expect(control).toBeEnabled();
  await control.page().mouse.move(0, 0);
  const foreground: string = await control.evaluate((element: HTMLElement): string => getComputedStyle(element).color);

  const filled: boolean = await control.evaluate((element: HTMLElement): boolean => element.classList.contains('btn-soft'));
  const before: readonly number[] = filled ? await backgroundChannels(control) : [];

  await control.hover();
  await expect(control).toHaveCSS('color', foreground);
  await expectHoverSurface(control);

  if (filled) {
    await expect
      .poll(async (): Promise<number> => {
        const after: readonly number[] = await backgroundChannels(control);

        return Math.max(...after.map((channel: number, index: number): number => Math.abs(channel - (before[index] ?? 0))));
      })
      .toBeGreaterThanOrEqual(16);
  }
}

async function backgroundChannels(control: Locator): Promise<readonly number[]> {
  return control.evaluate((element: HTMLElement): number[] => {
    const canvas: HTMLCanvasElement = document.createElement('canvas');
    const context: CanvasRenderingContext2D | null = canvas.getContext('2d');

    if (!context) throw new Error('Canvas is required to compare rendered hover colours.');

    const backgrounds: string[] = [];

    for (let ancestor: HTMLElement | null = element; ancestor; ancestor = ancestor.parentElement)
      backgrounds.unshift(getComputedStyle(ancestor).backgroundColor);

    context.fillStyle = '#fff';
    context.fillRect(0, 0, 1, 1);

    for (const colour of backgrounds) {
      context.fillStyle = colour;
      context.fillRect(0, 0, 1, 1);
    }

    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  });
}

async function expectHoverSurface(control: Locator): Promise<void> {
  await expect
    .poll(async (): Promise<boolean> =>
      control.evaluate((element: HTMLElement): boolean => {
        const sample: HTMLDivElement = document.createElement('div');

        sample.style.backgroundColor = 'var(--nori-action-hover-background, var(--sui-color-hover))';
        element.append(sample);
        const expected: string = getComputedStyle(sample).backgroundColor;

        sample.remove();

        return getComputedStyle(element).backgroundColor === expected;
      }),
    )
    .toBe(true);
}
