import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { staticServer } from './static-server.mts';

async function serve(t: TestContext): Promise<string> {
  const root: string = await mkdtemp(join(tmpdir(), 'nori-static-'));

  await writeFile(join(root, 'index.html'), '<title>Nori</title>');
  await writeFile(join(root, 'main.js'), 'export {};');
  const server: Server = staticServer(root, '/nori/');

  t.after(async (): Promise<void> => {
    await new Promise<void>((resolve: () => void, reject: (error: Error) => void): void => {
      server.close((error?: Error): void => (error ? reject(error) : resolve()));
      server.closeAllConnections();
    });
    await rm(root, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address: ReturnType<Server['address']> = server.address();

  if (!address || typeof address === 'string') throw new Error('Expected an ephemeral TCP port.');

  return `http://127.0.0.1:${String(address.port)}`;
}

await test('rejects malformed URL encoding and remains available for the next request', async (t: TestContext): Promise<void> => {
  const origin: string = await serve(t);

  assert.equal((await fetch(`${origin}/nori/%E0%A4%A`)).status, 400);
  const home: Response = await fetch(`${origin}/nori/`);

  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-type') ?? '', /text\/html/u);
  assert.equal(await home.text(), '<title>Nori</title>');
});

await test('serves assets below the base, redirects its root and rejects missing files without a fallback', async (t: TestContext): Promise<void> => {
  const origin: string = await serve(t);
  const redirect: Response = await fetch(`${origin}/nori`, { redirect: 'manual' });

  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('location'), '/nori/');
  assert.equal((await fetch(`${origin}/nori/main.js`)).status, 200);

  for (const path of ['/main.js', '/nori/missing.js', '/nori/ws/project', '/nori/%2e%2e%2fsecret'])
    assert.equal((await fetch(origin + path)).status, 404);
});
