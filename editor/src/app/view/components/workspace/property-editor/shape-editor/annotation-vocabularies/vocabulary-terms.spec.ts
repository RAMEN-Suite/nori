import { expect, it } from 'vitest';
import { type AttributeInput, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';

import { localizedText, type VocabularyProperty, type VocabularySource, type VocabularyTerm } from './annotation-vocabularies';
import { canonicalAnnotationType, VOCABULARY_TERMS } from './vocabulary-terms';
import { Languages } from '../../../../../../i18n/languages';

function find(type: string): VocabularyTerm {
  const found: VocabularyTerm | undefined = VOCABULARY_TERMS.find((entry: VocabularyTerm): boolean => entry.type === type);

  if (!found) throw new Error('Missing vocabulary term: ' + type);

  return found;
}

it('offers each readable type once with descriptions in every interface language', (): void => {
  expect(new Set(VOCABULARY_TERMS.map((entry: VocabularyTerm): string => entry.type)).size).toBe(VOCABULARY_TERMS.length);

  for (const entry of VOCABULARY_TERMS) {
    for (const language of Languages.supported) {
      const description: string | undefined = entry.descriptions[language];

      expect(description, entry.type + ' ' + language).toBeTruthy();
      expect(description?.length ?? 0, entry.type + ' ' + language).toBeLessThan(70);
    }
  }
});

it('maps every source term to exactly one type and keeps earlier names recognisable', (): void => {
  const terms: string[] = VOCABULARY_TERMS.flatMap((entry: VocabularyTerm): string[] =>
    entry.sources.map((source: VocabularySource): string => source.vocabulary + ':' + source.term),
  );

  expect(new Set(terms).size).toBe(terms.length);

  for (const [legacy, type] of Object.entries({
    p: 'paragraph',
    persName: 'person',
    E21_Person: 'person',
    pb: 'pageBreak',
    sic: 'apparentError',
    corr: 'apparentError',
    expan: 'abbreviation',
    emphasised: 'highlighted',
    commentary: 'editorialComment',
    line: 'manuscriptLine',
    group: 'organisation',
  })) {
    expect(canonicalAnnotationType(legacy), legacy).toBe(type);
  }

  expect(canonicalAnnotationType('customType')).toBe('customType');
});

it('creates a valid RAMEN model from every vocabulary term', (): void => {
  const model: RamenModel = RamenModel.create('Vocabulary');
  const node: Node = model.createNode({ name: 'Annotation', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  for (const entry of VOCABULARY_TERMS) {
    model.createAnnotationShape({
      node,
      type: entry.type,
      properties: entry.properties.map(({ name, typeId, bounds, constraints }: VocabularyProperty): AttributeInput => ({
        name,
        typeId,
        bounds,
        constraints,
      })),
    });
  }

  const result: ReturnType<RamenModel['validate']> = model.validate();

  expect(result.valid, JSON.stringify(result.diagnostics)).toBe(true);
});

it('types dates and links and restricts choices with value rules', (): void => {
  const model: RamenModel = RamenModel.create('Types');

  for (const type of ['sent', 'received', 'date']) {
    expect(
      find(type).properties.map((property: VocabularyProperty): string | undefined => model.getDataType(property.typeId)?.name),
    ).toEqual(['Date', 'Date', 'Date']);
  }

  expect(model.getDataType(find('pageBreak').properties[1]?.typeId ?? '')?.name).toBe('URI');
  expect(find('highlighted').properties[0]?.constraints?.[0]?.expression).toMatchObject({
    enum: ['underlined', 'italic', 'bold', 'spaced', 'superscript', 'smallCaps', 'rubricated', 'initial'],
  });
});

it('falls back to English for missing translations', (): void => {
  expect(localizedText({ en: 'Person', de: 'Person (DE)' }, 'de')).toBe('Person (DE)');
  expect(localizedText({ en: 'Person' }, 'it')).toBe('Person');
});
