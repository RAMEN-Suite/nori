import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { webBaseHref } from './web-base.mts';

execFileSync(
  process.execPath,
  ['node_modules/@angular/cli/bin/ng.js', 'build', 'editor', '--configuration=production,web', `--base-href=${webBaseHref()}`],
  { stdio: 'inherit' },
);

// Only browser/ is published, so ship the third-party licence notices with the site.
copyFileSync('dist/web/3rdpartylicenses.txt', 'dist/web/browser/3rdpartylicenses.txt');
