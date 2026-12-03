import { type Page } from '@playwright/test';

/** Option-Tab includes clickable controls in macOS WebKit's native keyboard navigation. */
export async function tab(page: Page, direction: 'forward' | 'backward' = 'forward'): Promise<void> {
  const includeButtons: boolean = process.platform === 'darwin' && page.context().browser()?.browserType().name() === 'webkit';
  const modifiers: string = (includeButtons ? 'Alt+' : '') + (direction === 'backward' ? 'Shift+' : '');

  await page.keyboard.press(modifiers + 'Tab');
}
