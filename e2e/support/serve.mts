/**
 * Serves a production build for Playwright the way a static web host would:
 * existing files are returned as-is, missing assets return 404 and every other path falls back to index.html.
 *
 * Usage: node e2e/support/serve.mts <directory> <port>
 */
import { createReadStream, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const root: string = resolve(process.argv[2] ?? 'dist/e2e/browser');
const port: number = Number(process.argv[3] ?? '4201');
const types: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
};

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function resolveTarget(url: string | undefined): string | null {
  const path: string = decodeURIComponent(new URL(url ?? '/', 'http://localhost').pathname);
  const file: string = resolve(join(root, path));
  if ((file === root || file.startsWith(root + sep)) && isFile(file)) return file;
  // Unknown files are real 404s, so a missing chunk is not hidden behind index.html.
  return extname(path) ? null : join(root, 'index.html');
}

function handle(request: IncomingMessage, response: ServerResponse): void {
  const target: string | null = resolveTarget(request.url);
  if (!target) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': types[extname(target)] ?? 'application/octet-stream' });
  createReadStream(target).pipe(response);
}

if (!isFile(join(root, 'index.html'))) throw new Error(`No build found in ${root}. Run npm run build:e2e first.`);
createServer(handle).listen(port, '127.0.0.1', (): void => {
  console.log(`Serving ${root} on http://127.0.0.1:${String(port)}`);
});
