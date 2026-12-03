import { expect, it } from 'vitest';
import { type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type AnnotationShape } from '@ramen-suite/core/ramen';

import { annotationPresetInput } from './annotation-preset-input';
import { type VocabularyTerm } from './annotation-vocabularies';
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

  expect(a.description).toBe('Optisch hervorgehobener Text, z. B. unterstrichen.');
  expect(a.properties[0]?.constraints?.[0]?.id).not.toBe(b.properties[0]?.constraints?.[0]?.id);
  expect(a.ext?.['vocabulary']).toMatchObject({ id: 'nori', term: 'highlighted' });
  expect(a.ext?.['vocabularies']).toMatchObject([{ id: 'nori' }, { id: 'tei', term: 'hi' }, { id: 'atag', term: 'emphasised' }]);
  expect(
    annotationPresetInput(first.id, highlighted, 'en', (name: string): name is 'rendition' => name === 'rendition').properties,
  ).toEqual([]);
  expect(model.validate().valid).toBe(true);
});
