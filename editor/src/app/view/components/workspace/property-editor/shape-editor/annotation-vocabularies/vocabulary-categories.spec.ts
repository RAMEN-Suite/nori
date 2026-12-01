import { beforeAll, expect, it } from 'vitest';

import {
  type CategorizedAnnotation,
  canonicalAnnotationType,
  loadCategorizedVocabularies,
  type VocabularySource,
} from './vocabulary-categories';
import { type VocabularyProperty, type VocabularyId } from './annotation-vocabularies';

let entries: readonly CategorizedAnnotation[];

beforeAll(async (): Promise<void> => {
  entries = await loadCategorizedVocabularies();
});

it('places entries from different vocabularies in the same semantic categories', (): void => {
  expect(entries.find((entry: CategorizedAnnotation): boolean => entry.type === 'person')?.category).toBe('entities');
  expect(entries.find((entry: CategorizedAnnotation): boolean => entry.type === 'emphasised')?.category).toBe('layout');
  expect(entries.find((entry: CategorizedAnnotation): boolean => entry.type === 'abbr')?.category).toBe('editorial');
  expect(entries.find((entry: CategorizedAnnotation): boolean => entry.type === 'literatureReference')?.category).toBe(
    'references',
  );
  expect(entries.find((entry: CategorizedAnnotation): boolean => entry.type === 'sent')?.category).toBe('correspondence');
  expect(entries.find((entry: CategorizedAnnotation): boolean => entry.type === 'received')?.category).toBe('correspondence');
  expect(entries.some((entry: CategorizedAnnotation): boolean => entry.type === 'elementSpec')).toBe(false);
});

it('combines equivalent definitions while retaining their complete provenance', (): void => {
  const people: readonly CategorizedAnnotation[] = entries.filter(
    (entry: CategorizedAnnotation): boolean => entry.type === 'person',
  );

  expect(people).toHaveLength(1);
  expect(people[0]?.sources.map((source: VocabularySource): string[] => [source.vocabulary.id, source.term])).toEqual([
    ['tei', 'persName'],
    ['atag', 'person'],
    ['cidoc', 'E21_Person'],
  ]);

  const cells: readonly CategorizedAnnotation[] = entries.filter(
    (entry: CategorizedAnnotation): boolean => entry.type === 'cell',
  );

  expect(cells).toHaveLength(1);
  expect(cells[0]?.sources.map((source: VocabularySource): VocabularyId => source.vocabulary.id)).toEqual(['tei', 'atag']);
});

it('offers one default per name rather than ambiguous duplicate choices', (): void => {
  const gaps: readonly CategorizedAnnotation[] = entries.filter((entry: CategorizedAnnotation): boolean => entry.type === 'gap');

  expect(gaps).toHaveLength(1);
  expect(gaps[0]?.properties.map((property: VocabularyProperty): string => property.name)).toEqual([
    'reason',
    'unit',
    'quantity',
  ]);
  expect(new Set(entries.map((entry: CategorizedAnnotation): string => entry.type)).size).toBe(entries.length);
});

it('retains every curated element once and excludes technical categories', (): void => {
  const terms: string[] = entries.flatMap((entry: CategorizedAnnotation): string[] =>
    entry.sources
      .filter((source: VocabularySource): boolean => source.vocabulary.id === 'tei')
      .map((source: VocabularySource): string => source.term),
  );

  expect(terms).toHaveLength(79);
  expect(new Set(terms).size).toBe(79);
  expect(new Set(entries.map((entry: CategorizedAnnotation): string => entry.key)).size).toBe(entries.length);
  expect(
    entries.every((entry: CategorizedAnnotation): boolean =>
      ['structure', 'editorial', 'entities', 'references', 'language', 'layout', 'correspondence', 'images'].includes(
        entry.category,
      ),
    ),
  ).toBe(true);
});

it('merges synonymous annotations but keeps meaningful distinctions', (): void => {
  for (const [alias, canonical] of Object.entries({
    p: 'paragraph',
    item: 'listItem',
    lb: 'lineBreak',
    persName: 'person',
    placeName: 'place',
    orgName: 'organisation',
    expan: 'expansion',
    del: 'deleted',
    hi: 'emphasised',
    commentary: 'note',
    bibl: 'literatureReference',
  })) {
    expect(
      entries.some((entry: CategorizedAnnotation): boolean => entry.type === alias),
      alias,
    ).toBe(false);
    expect(
      entries.filter((entry: CategorizedAnnotation): boolean => entry.type === canonical),
      canonical,
    ).toHaveLength(1);
    expect(canonicalAnnotationType(alias)).toBe(canonical);
  }

  expect(entries.find((entry: CategorizedAnnotation): boolean => entry.type === 'emphasised')?.properties[0]?.options).toContain(
    'underlined',
  );
  expect(
    entries
      .find((entry: CategorizedAnnotation): boolean => entry.type === 'deleted')
      ?.properties.map((property: VocabularyProperty): string => property.name),
  ).toContain('originalText');

  for (const type of ['emph', 'emphasised', 'l', 'line', 'organisation', 'group', 'corr', 'correction']) {
    expect(
      entries.some((entry: CategorizedAnnotation): boolean => entry.type === type),
      type,
    ).toBe(true);
  }
});

it('groups letter parts together while keeping glyphs under writing and layout', (): void => {
  for (const type of [
    'sent',
    'received',
    'opener',
    'closer',
    'postscript',
    'address',
    'addrLine',
    'salute',
    'signed',
    'dateline',
  ]) {
    expect(entries.find((entry: CategorizedAnnotation): boolean => entry.type === type)?.category, type).toBe('correspondence');
  }

  const glyph: CategorizedAnnotation | undefined = entries.find((entry: CategorizedAnnotation): boolean => entry.type === 'g');

  expect(glyph?.category).toBe('layout');
  expect(glyph?.properties.map((property: VocabularyProperty): string => property.name)).toEqual(['ref']);
  expect(entries.some((entry: CategorizedAnnotation): boolean => entry.type.includes('writingSession'))).toBe(false);
});

it('offers four unique image annotations without duplicating selector geometry as properties', (): void => {
  for (const type of ['figure', 'seal', 'stamp', 'watermark']) {
    const matches: readonly CategorizedAnnotation[] = entries.filter(
      (entry: CategorizedAnnotation): boolean => entry.type === type,
    );

    expect(matches).toHaveLength(1);
    expect(matches[0]?.category).toBe('images');
    expect(matches[0]?.properties).toEqual([]);
  }
});
