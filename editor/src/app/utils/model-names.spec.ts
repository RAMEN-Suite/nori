import { expect, it } from 'vitest';
import { availableName, copyName, exportFileName, nameLength } from './model-names';

it('appends the first free numeric suffix and keeps every candidate within the limit', (): void => {
  const taken: ReadonlySet<string> = new Set(['title', 'title2', 'abcdefghij']);
  const isTaken: (name: string) => boolean = (name: string): boolean => taken.has(name);

  expect(availableName('subtitle', isTaken, 10)).toBe('subtitle');
  expect(availableName('title', isTaken, 10)).toBe('title3');
  expect(availableName('abcdefghijk', isTaken, 10)).toBe('abcdefghi2');
});

it('counts Unicode code points rather than UTF-16 units', (): void => {
  expect(copyName('𝔄𝔅𝔆', 6)).toBe('𝔄𝔅Copy');
  expect(availableName('𝔄𝔅', (name: string): boolean => name === '𝔄𝔅', 2)).toBe('𝔄2');
});

it('derives lowercase export file names from model names', (): void => {
  expect(exportFileName('Letter Edition', 'json')).toBe('letteredition.json');
});

it('counts actual code points without changing the property name being validated', (): void => {
  expect(nameLength('𐐨'.repeat(40))).toBe(40);
  expect(nameLength('a'.repeat(41))).toBe(41);
  expect(nameLength('e\u0301')).toBe(2);
});
