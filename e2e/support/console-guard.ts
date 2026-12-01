import { test as base, expect, type ConsoleMessage } from '@playwright/test';

export type AppTarget = 'production' | 'development';

interface Fixtures {
  /** Which build the suite runs against; set per config, see `playwright.config.ts`. */
  appTarget: AppTarget;
  /** Automatic fixture without a value; it only observes the page. */
  consoleGuard: undefined;
}

/**
 * Development-only exception. With motion off or inside the workspace, `app.config.ts` skips the router's view
 * transition. Angular's router then logs the resulting AbortError with `console.error`, but only when `ngDevMode`
 * is on; production builds stay silent. Only that skip is allowed, and only against the development server.
 */
function isExpectedDevelopmentMessage(message: ConsoleMessage, target: AppTarget): boolean {
  return target === 'development' && /\bAbortError\b/.test(message.text()) && /\bskip/i.test(message.text());
}

function describe(message: ConsoleMessage): string {
  const { url, lineNumber } = message.location();
  return `${message.text()}${url ? ` (${url}:${String(lineNumber)})` : ''}`;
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
      page.on('pageerror', (error: Error): void => {
        errors.push(`Uncaught: ${error.stack ?? error.message}`);
      });
      page.on('console', (message: ConsoleMessage): void => {
        if (message.type() === 'warning') warnings.push(describe(message));
        else if (message.type() === 'error' && !isExpectedDevelopmentMessage(message, appTarget)) errors.push(describe(message));
      });
      await use(undefined);
      if (warnings.length)
        await testInfo.attach('console-warnings.txt', { body: warnings.join('\n'), contentType: 'text/plain' });
      expect(errors, 'The browser console must stay free of errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
