import { createReadStream, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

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

function resolveFile(root: string, base: string, pathname: string): string | null {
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

function handle(root: string, base: string, request: IncomingMessage, response: ServerResponse): void {
  const pathname: string | null = decodeRequestPath(request.url ?? '/');

  if (pathname === null) {
    response.writeHead(400).end();

    return;
  }

  if (`${pathname}/` === base) {
    response.writeHead(301, { location: base }).end();

    return;
  }

  const file: string | null = resolveFile(root, base, pathname);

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

/** Serves files under a deployment base path, with real 404s and no route fallback. */
export function staticServer(root: string, base: string): Server {
  if (!isFile(join(root, 'index.html'))) throw new Error(`No build found in ${root}. Run npm run build:web first.`);

  return createServer((request: IncomingMessage, response: ServerResponse): void => handle(root, base, request, response));
}
