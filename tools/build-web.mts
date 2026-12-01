import { execFileSync } from 'node:child_process';
import { webBaseHref } from './web-base.mts';

execFileSync(
  process.execPath,
  ['node_modules/@angular/cli/bin/ng.js', 'build', 'editor', '--configuration=production,web', `--base-href=${webBaseHref()}`],
  { stdio: 'inherit' },
);
