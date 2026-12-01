import { test as base, expect, type ConsoleMessage, type JSHandle } from '@playwright/test';

export type AppTarget = 'production' | 'development';

interface Fixtures {
  /** Which build the suite runs against; set per config, see `support/config.ts`. */
  appTarget: AppTarget;
  /** Automatic fixture without a value; it only observes the page. */
  consoleGuard: undefined;
}

interface ErrorDetails {
  readonly name: string;
  readonly message: string;
}

/**
 * Development-only exception. With motion off or inside the workspace, `app.config.ts` calls `skipTransition()` on
 * the router's view transition. Angular's router then logs the rejected `ready` promise with `console.error`, but
 * only when `ngDevMode` is on; production builds stay silent. Each engine words the AbortError differently; only
 * these exact messages for an explicit `skipTransition()` are allowed. Firefox's wording is unconfirmed: if a dev run
 * fails with a different skip message, add that exact text here.
 */
const SKIPPED_TRANSITION_MESSAGES: ReadonlySet<string> = new Set([
  'Transition was skipped', // Chromium, older releases
  'Transition was skipped. skipTransition() called', // Chromium
  'Skipped ViewTransition due to skipTransition() call', // Firefox
  'Skipping view transition because skipTransition() was called.', // WebKit
]);

/** Reads `name` and `message` of error arguments; Firefox reports them only as `JSHandle@object` in `text()`. */
async function errorDetails(argument: JSHandle): Promise<ErrorDetails | null> {
  try {
    return await argument.evaluate((value: unknown): ErrorDetails | null =>
      value instanceof Error || value instanceof DOMException ? { name: value.name, message: value.message } : null,
    );
  } catch {
    return null;
  }
}

async function describe(message: ConsoleMessage): Promise<{ text: string; errors: readonly ErrorDetails[] }> {
  const details: readonly (ErrorDetails | null)[] = await Promise.all(message.args().map(errorDetails));
  const errors: readonly ErrorDetails[] = details.filter((detail): detail is ErrorDetails => detail !== null);
  const text: string = errors.length ? errors.map((error): string => `${error.name}: ${error.message}`).join(' ') : message.text();
  const { url, lineNumber } = message.location();
  return { text: `${text}${url ? ` (${url}:${String(lineNumber)})` : ''}`, errors };
}

function isExpectedDevelopmentError(target: AppTarget, message: ConsoleMessage, errors: readonly ErrorDetails[]): boolean {
  const [error] = errors;
  return (
    target === 'development' &&
    message.args().length === 1 &&
    error?.name === 'AbortError' &&
    SKIPPED_TRANSITION_MESSAGES.has(error.message)
  );
}

/**
 * Use this `test` in every spec. It fails a test on `console.error` and uncaught page errors, and attaches
 * console warnings as a diagnostic without failing.
 */
export const test: ReturnType<typeof base.extend<Fixtures>> = base.extend<Fixtures>({
  appTarget: ['production', { option: true }],
  consoleGuard: [
    async ({ page, appTarget }, use, testInfo): Promise<void> => {
      const errors: string[] = [];
      const warnings: string[] = [];
      // Arguments must be read while the page is alive, so collect the reads and await them after the test.
      const pending: Promise<void>[] = [];
      page.on('pageerror', (error: Error): void => {
        errors.push(`Uncaught: ${error.stack ?? error.message}`);
      });
      page.on('console', (message: ConsoleMessage): void => {
        if (message.type() === 'warning') {
          pending.push(
            describe(message).then(({ text }): void => {
              warnings.push(text);
            }),
          );
          return;
        }
        if (message.type() !== 'error') return;
        pending.push(
          describe(message).then(({ text, errors: details }): void => {
            if (!isExpectedDevelopmentError(appTarget, message, details)) errors.push(text);
          }),
        );
      });
      await use(undefined);
      await Promise.all(pending);
      if (warnings.length)
        await testInfo.attach('console-warnings.txt', { body: warnings.join('\n'), contentType: 'text/plain' });
      expect(errors, 'The browser console must stay free of errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
