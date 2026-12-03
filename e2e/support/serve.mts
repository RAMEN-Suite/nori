// Match static hosting: serve existing files below the base path without a route fallback.
import { createReadStream, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

import { webBaseHref } from '../../tools/web-base.mts';

const root: string = resolve('dist/web/browser');
const base: string = webBaseHref();
const port: number = Number(process.argv[2] ?? '4201');
const types: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mov': 'video/quicktime',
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

function resolveFile(pathname: string): string | null {
  if (!pathname.startsWith(base)) return null;

  const relative: string = pathname.slice(base.length);
  const file: string = resolve(join(root, relative.endsWith('/') || !relative ? join(relative, 'index.html') : relative));

  return (file === root || file.startsWith(root + sep)) && isFile(file) ? file : null;
}

function decodeRequestPath(url: string): string | null {
  try {
    return decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return null;
  }
}

function handle(request: IncomingMessage, response: ServerResponse): void {
  const pathname: string | null = decodeRequestPath(request.url ?? '/');

  if (pathname === null) {
    response.writeHead(400).end();

    return;
  }

  if (`${pathname}/` === base) {
    response.writeHead(301, { location: base }).end();

    return;
  }

  const file: string | null = resolveFile(pathname);

  if (!file) {
    response.writeHead(404).end();

    return;
  }

  response.writeHead(200, {
    'content-type': types[extname(file)] ?? 'application/octet-stream',
    'content-length': statSync(file).size,
  });
  createReadStream(file).pipe(response);
}

if (!isFile(join(root, 'index.html'))) throw new Error(`No build found in ${root}. Run npm run build:web first.`);

createServer(handle).listen(port, '127.0.0.1', (): void => {
  console.log(`Serving ${root} at http://127.0.0.1:${String(port)}${base}`);
});
