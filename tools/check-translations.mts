import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const TRANSLATION_NAMESPACES: ReadonlySet<string> = new Set([
  'common',
  'home',
  'settings',
  'create',
  'open',
  'editor',
  'viewport',
  'validation',
]);

const QUOTED_KEY_PATTERN: RegExp = /(['"`])([a-zA-Z][\w-]*(?:\.[\w-]+)+\.?)\1/gu;
const TEMPLATE_PREFIX_PATTERN: RegExp = /`([a-zA-Z][\w-]*(?:\.[\w-]+)*\.)\$\{/gu;

/** Collects leaf keys without depending on a particular catalogue structure. */
export function translationKeys(value: unknown, prefix: string = ''): readonly string[] {
  if (typeof value === 'string') return [prefix];

  if (!value || typeof value !== 'object') return [];

  return Object.entries(value).flatMap(([key, child]: [string, unknown]): readonly string[] =>
    translationKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

/** Checks literal keys and the namespace of composed keys; runtime suffixes need workflow tests. */
export function missingTranslationKeys(source: string, keys: ReadonlySet<string>): readonly string[] {
  const quoted: string[] = [...source.matchAll(QUOTED_KEY_PATTERN)].map((match: RegExpExecArray): string => match[2] ?? '');
  const templates: string[] = [...source.matchAll(TEMPLATE_PREFIX_PATTERN)].map(
    (match: RegExpExecArray): string => match[1] ?? '',
  );

  return [...new Set([...quoted, ...templates])].filter((key: string): boolean => {
    if (!TRANSLATION_NAMESPACES.has(key.split('.')[0] ?? '') || keys.has(key)) return false;

    const prefix: string = key.endsWith('.') ? key : `${key}.`;

    return ![...keys].some((candidate: string): boolean => candidate.startsWith(prefix));
  });
}

function checkTranslations(): void {
  const root: string = fileURLToPath(new URL('../', import.meta.url));
  const catalogue: unknown = JSON.parse(readFileSync(resolve(root, 'editor/src/app/i18n/en.json'), 'utf8'));
  const keys: ReadonlySet<string> = new Set(translationKeys(catalogue));
  const files: string[] = globSync('editor/src/app/**/*.{ts,html}', { cwd: root, exclude: ['**/*.spec.ts'] });
  const missing: string[] = files.flatMap((file: string): readonly string[] =>
    missingTranslationKeys(readFileSync(resolve(root, file), 'utf8'), keys).map((key: string): string => `${file}: ${key}`),
  );

  if (missing.length) {
    console.error(missing.join('\n'));
    process.exitCode = 1;
  } else console.log(`Checked translation references in ${files.length} source files.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) checkTranslations();
