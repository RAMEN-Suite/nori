import { type BrowserContext, type Locator, type Page, type Route } from '@playwright/test';

import { tab } from '../support/keyboard';
import { expect, test } from '../support/console-guard';
import { configureApp, createExample, createProject } from '../support/workspace';

test('keeps the selected language and theme after reload', async ({ page }: { page: Page }): Promise<void> => {
  await createProject(page, 'Settings edition');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Settings', exact: true });

  await dialog.getByRole('radio', { name: 'Catppuccin Mocha', exact: true }).check();
  await dialog.getByRole('combobox', { name: 'Language', exact: true }).click();
  await page.getByRole('option', { name: 'Deutsch', exact: true }).click();

  await expect(page.getByRole('dialog', { name: 'Einstellungen', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  const restored: Locator = page.getByRole('dialog', { name: 'Einstellungen', exact: true });

  await expect(restored.getByRole('radio', { name: 'Catppuccin Mocha', exact: true })).toBeChecked();
  await expect(restored.getByRole('combobox', { name: 'Sprache', exact: true })).toContainText('Deutsch');
});

test(
  'traps keyboard focus in settings and returns it to the opener after Escape',
  { tag: '@smoke' },
  async ({ page, browserName }: { page: Page; browserName: string }): Promise<void> => {
    await createProject(page, 'Keyboard settings');
    const opener: Locator = page.getByRole('button', { name: 'Settings', exact: true });

    await opener.focus();
    await expect(opener).toBeFocused();
    await opener.press('Enter');
    const dialog: Locator = page.getByRole('dialog', { name: 'Settings', exact: true });

    await dialog.getByRole('tab', { name: 'Shortcuts', exact: true }).click();
    // macOS WebKit skips buttons in its default Tab navigation; Linux WebKit includes them.

    const lastControl: Locator =
      browserName === 'webkit' && process.platform === 'darwin'
        ? dialog.getByRole('textbox', { name: 'Settings', exact: true })
        : dialog.getByRole('button', { name: 'Restore default shortcuts', exact: true });

    await expect(lastControl).toBeVisible();
    await dialog.getByRole('button', { name: 'Close', exact: true }).focus();
    await page.keyboard.press('Shift+Tab');

    await expect(lastControl).toBeFocused();
    // Leave shortcut recording before testing dialog dismissal.
    await dialog.getByRole('button', { name: 'Close', exact: true }).focus();
    await page.keyboard.press('Escape');

    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  },
);

test('persists a reassigned shortcut and releases its former key', async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
  const region: Locator = page.getByRole('region', { name: 'Base nodes', exact: true });

  await expect(region).toBeVisible();
  await page.keyboard.press('b');
  await expect(region).toBeHidden();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Settings', exact: true });

  await dialog.getByRole('tab', { name: 'Shortcuts', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Base nodes', exact: true }).press('Shift+Q');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('dialog', { includeHidden: true })).toHaveCount(0);
  await expect(region).toBeHidden();
  await page.keyboard.press('b');

  await expect(region).toBeHidden();
  await page.keyboard.press('Shift+Q');

  await expect(region).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
  await expect(region).toBeVisible();

  await page.keyboard.press('b');

  await expect(region).toBeVisible();
  await page.keyboard.press('Shift+Q');

  await expect(region).toBeHidden();
});

/** Moves focus forward with Tab until the target has it, proving that it is reachable without a pointer. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let presses: number = 0; presses < 120; presses++) {
    if (await target.evaluate((element: Element): boolean => element === document.activeElement)) return;

    await tab(page);
  }

  await expect(target).toBeFocused();
}

test(
  'selects, renames and restores a node using only the keyboard',
  { tag: '@smoke' },
  async ({ page }: { page: Page }): Promise<void> => {
    await createExample(page);
    const refinements: Locator = page.getByRole('region', { name: 'Refinements', exact: true });
    const person: Locator = refinements.getByRole('button', { name: 'Person', exact: true });
    const agent: Locator = refinements.getByRole('button', { name: 'Agent', exact: true });

    await tabTo(page, person);
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { level: 1, name: 'Person', exact: true })).toBeVisible();
    // The first "Edit node" control opens the node dialog; the second opens the full editor.
    const edit: Locator = page
      .getByRole('region', { name: 'Details', exact: true })
      .last()
      .getByRole('button', { name: 'Edit node', exact: true })
      .first();

    await tabTo(page, edit);
    await page.keyboard.press('Enter');
    const dialog: Locator = page.getByRole('dialog', { name: 'Edit node', exact: true, includeHidden: true });
    const name: Locator = dialog.getByRole('textbox', { name: 'Node name', exact: true });

    await expect(name).toBeFocused();
    await page.keyboard.press('Escape');

    await expect(dialog).toHaveCount(0);
    await expect(edit).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(name).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a');
    // One input event, as from paste or an input method: the dialog saves every input as its own undo step.
    await page.keyboard.insertText('Agent');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');

    await expect(dialog).toHaveCount(0);
    await expect(agent).toBeVisible();
    await expect(person).toHaveCount(0);
    await expect(edit).toBeFocused();
    await expect(page.getByRole('button', { name: 'Undo change', exact: true })).toBeEnabled();
    await page.keyboard.press('ControlOrMeta+z');

    await expect(person).toBeVisible();
  },
);

async function openSettings(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog: Locator = page.getByRole('dialog', { name: 'Settings', exact: true });

  await expect(dialog).toBeVisible();

  return dialog;
}

async function closeSettings(dialog: Locator): Promise<void> {
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog.page().getByRole('dialog', { includeHidden: true })).toHaveCount(0);
}

test(
  'follows the device colour scheme in System mode and keeps an explicit theme after reload',
  { tag: '@smoke' },
  async ({ page }: { page: Page }): Promise<void> => {
    const root: Locator = page.locator('html');

    await page.emulateMedia({ colorScheme: 'dark' });
    await configureApp(page, { theme: 'system' }, true);
    await createProject(page, 'Theme edition');

    await expect(root).toHaveCSS('color-scheme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });

    await expect(root).toHaveCSS('color-scheme', 'light');
    const settings: Locator = await openSettings(page);

    await expect(settings.getByRole('radio', { name: 'System', exact: true })).toBeChecked();
    await settings.getByRole('radio', { name: 'Default Dark', exact: true }).check();

    await expect(root).toHaveCSS('color-scheme', 'dark');
    await closeSettings(settings);
    await page.reload();

    await expect(root).toHaveCSS('color-scheme', 'dark');
    const restored: Locator = await openSettings(page);

    await expect(restored.getByRole('radio', { name: 'Default Dark', exact: true })).toBeChecked();
    await restored.getByRole('radio', { name: 'System', exact: true }).check();

    await expect(root).toHaveCSS('color-scheme', 'light');
    await closeSettings(restored);
    await page.reload();
    await page.emulateMedia({ colorScheme: 'dark' });

    await expect(root).toHaveCSS('color-scheme', 'dark');
  },
);

/** Counts dialog animations started since the last page load. */
async function recordDialogAnimations(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript((): void => {
    const started: string[] = [];

    Reflect.set(window, '__dialogAnimations', started);
    document.addEventListener(
      'animationstart',
      (event: AnimationEvent): void => {
        if (event.target instanceof HTMLDialogElement) started.push(event.animationName);
      },
      true,
    );
  });

  return (): Promise<number> =>
    page.evaluate((): number => {
      const started: unknown = Reflect.get(window, '__dialogAnimations');

      return Array.isArray(started) ? started.length : -1;
    });
}

test('removes dialog motion when animations are turned off although the device allows motion', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await configureApp(page, { animations: true }, true);
  const dialogAnimations: () => Promise<number> = await recordDialogAnimations(page);

  await createProject(page, 'Motion edition');
  const settings: Locator = await openSettings(page);

  await expect.poll(dialogAnimations).toBeGreaterThan(0);
  await settings.getByRole('switch', { name: 'Animations', exact: true }).click();

  await expect(settings.getByRole('switch', { name: 'Animations', exact: true })).not.toBeChecked();
  await closeSettings(settings);
  await page.reload();
  const reopened: Locator = await openSettings(page);

  await expect(reopened.getByRole('switch', { name: 'Animations', exact: true })).not.toBeChecked();
  await expect(reopened).toHaveCSS('animation-name', 'none');

  expect(await dialogAnimations()).toBe(0);
});

test(
  'opens help links in a separate page without replacing the editor',
  { tag: '@smoke' },
  async ({ page, context }: { page: Page; context: BrowserContext }): Promise<void> => {
    // Answer locally so the test checks navigation, not the availability of the external site.
    await context.route('https://ramen-schema.org/**', (route: Route): Promise<void> => route.fulfill({ body: 'RAMEN Schema' }));
    await createProject(page, 'Help edition');
    const editor: string = page.url();
    const settings: Locator = await openSettings(page);

    await settings.getByRole('tab', { name: 'Help & support', exact: true }).click();
    const opening: Promise<Page> = page.waitForEvent('popup');

    await settings.getByRole('link', { name: 'RAMEN Schema', exact: true }).click();
    const help: Page = await opening;

    await expect(help).toHaveURL('https://ramen-schema.org/');
    expect(await help.evaluate((): boolean => window.opener === null)).toBe(true);
    await expect(page).toHaveURL(editor);
    await expect(settings).toBeVisible();
  },
);
