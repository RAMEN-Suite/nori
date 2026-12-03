import { type APIRequestContext, type APIResponse } from '@playwright/test';

import { expect, test, type AppTarget } from '../support/console-guard';

test('rejects a malformed URL without stopping the static server', async ({
  request,
  appTarget,
}: {
  request: APIRequestContext;
  appTarget: AppTarget;
}): Promise<void> => {
  test.skip(appTarget !== 'production', 'This contract belongs to the static test server.');
  const malformed: APIResponse = await request.get('./%E0%A4%A');

  expect(malformed.status()).toBe(400);

  const home: APIResponse = await request.get('./');

  expect(home.status()).toBe(200);
  expect(home.headers()['content-type']).toContain('text/html');
});
