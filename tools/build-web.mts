import { execFileSync } from 'node:child_process';
import { webBaseHref } from './web-base.mts';

// Builds the GitHub Pages site into dist/web/browser. Playwright tests this exact build under the same base path.
execFileSync(
  process.execPath,
  ['node_modules/@angular/cli/bin/ng.js', 'build', 'editor', '--configuration=production,web', `--base-href=${webBaseHref()}`],
  { stdio: 'inherit' },
);
