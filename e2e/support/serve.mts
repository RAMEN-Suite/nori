import { resolve } from 'node:path';

import { webBaseHref } from '../../tools/web-base.mts';
import { staticServer } from '../../tools/static-server.mts';

const root: string = resolve('dist/web/browser');
const base: string = webBaseHref();
const port: number = Number(process.argv[2] ?? '4201');

staticServer(root, base).listen(port, '127.0.0.1', (): void => {
  console.log(`Serving ${root} at http://127.0.0.1:${String(port)}${base}`);
});
