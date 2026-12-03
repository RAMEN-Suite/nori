import assert from 'node:assert/strict';
import { test } from 'node:test';

import { missingTranslationKeys, translationKeys } from './check-translations.mts';

const keys: ReadonlySet<string> = new Set(translationKeys({ editor: { title: 'Title', propertyCount: { exact: 'Exactly' } } }));

await test('reports a removed literal key, including a key stored in a lookup table', (): void => {
  assert.deepEqual(missingTranslationKeys("const labels = { exact: 'editor.propertyCount.exact' }; t('editor.deleted')", keys), [
    'editor.deleted',
  ]);
  assert.deepEqual(missingTranslationKeys("'editor.propertyCount.exact'", new Set(['settings.title'])), [
    'editor.propertyCount.exact',
  ]);
});

await test('checks composed namespaces without mistaking Angular expressions for translation keys', (): void => {
  assert.deepEqual(missingTranslationKeys('t(`editor.removed.${key}`)', keys), ['editor.removed.']);
  assert.deepEqual(missingTranslationKeys('t(`editor.propertyCount.${key}`)', keys), []);
  assert.deepEqual(missingTranslationKeys('<div (click)="editor.hide(true)" [value]="editor.title()">', keys), []);
});
