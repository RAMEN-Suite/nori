import { expect, it } from 'vitest';
import { type AttributeInput, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type AnnotationShape } from '@ramen-suite/core/ramen';

import { annotationPresetInput } from './annotation-preset-input';
import { type VocabularyProperty, type VocabularyTerm } from './annotation-vocabularies';
import { VOCABULARY_TERMS } from './vocabulary-terms';

it('creates independent annotation types with value rules, equivalents and inherited properties', (): void => {
  const highlighted: VocabularyTerm | undefined = VOCABULARY_TERMS.find(
    (entry: VocabularyTerm): boolean => entry.type === 'highlighted',
  );

  if (!highlighted) throw new Error('Missing highlighted term');

  const model: RamenModel = RamenModel.create('Vocabulary import');
  const first: Node = model.createNode({ name: 'FirstNote', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const second: Node = model.createNode({ name: 'SecondNote', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const a: AnnotationShape = model.createAnnotationShape(
    annotationPresetInput(first.id, highlighted, 'de', (): false => false),
  ).element;
  const b: AnnotationShape = model.createAnnotationShape(
    annotationPresetInput(second.id, highlighted, 'de', (): false => false),
  ).element;

  expect(a.description).toBe(highlighted.descriptions.de);
  expect(a.properties[0]?.constraints?.[0]?.id).not.toBe(b.properties[0]?.constraints?.[0]?.id);
  expect(a.ext?.['vocabulary']).toMatchObject({ id: 'nori', term: 'highlighted' });
  expect(a.ext?.['vocabularies']).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 'nori', term: 'highlighted' }),
      expect.objectContaining({ id: 'tei', term: 'hi' }),
      expect.objectContaining({ id: 'atag', term: 'emphasised' }),
    ]),
  );
  expect(
    annotationPresetInput(first.id, highlighted, 'en', (name: string): name is 'rendition' => name === 'rendition').properties,
  ).toEqual([]);
  expect(model.validate().valid).toBe(true);
});

it('detaches editable bounds and rule expressions from the vocabulary definitions', (): void => {
  const term: VocabularyTerm | undefined = VOCABULARY_TERMS.find(
    (entry: VocabularyTerm): boolean => entry.type === 'highlighted',
  );

  if (!term) throw new Error('Missing fixture term.');

  const input: ReturnType<typeof annotationPresetInput> = annotationPresetInput('node', term, 'en', (): boolean => false);

  const property: AttributeInput | undefined = input.properties?.[0];
  const original: VocabularyProperty | undefined = term.properties[0];

  if (!property || !original) throw new Error('Missing fixture property.');

  const expression: unknown = property.constraints?.[0]?.expression;
  const originalExpression: unknown = original.constraints?.[0]?.expression;

  expect(property.bounds).toEqual(original.bounds);
  expect(property.bounds).not.toBe(original.bounds);
  expect(expression).toEqual(originalExpression);
  expect(expression).not.toBe(originalExpression);
});
