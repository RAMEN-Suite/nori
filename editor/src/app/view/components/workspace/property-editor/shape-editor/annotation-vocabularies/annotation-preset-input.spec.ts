import { expect, it } from 'vitest';
import { type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type AnnotationShape } from '@ramen-suite/core/ramen';

import { annotationPresetInput } from './annotation-preset-input';
import { loadCategorizedVocabularies, type CategorizedAnnotation } from './vocabulary-categories';

it('creates independent quick suggestions with vocabulary rules and inherited properties', async (): Promise<void> => {
  const entries: readonly CategorizedAnnotation[] = await loadCategorizedVocabularies();
  const emphasis: CategorizedAnnotation | undefined = entries.find(
    (entry: CategorizedAnnotation): boolean => entry.type === 'emphasised',
  );

  if (!emphasis) throw new Error('Missing emphasis template');

  const model: RamenModel = RamenModel.create('Suggestion import');
  const first: Node = model.createNode({ name: 'FirstNote', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const second: Node = model.createNode({ name: 'SecondNote', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const a: AnnotationShape = model.createAnnotationShape(
    annotationPresetInput(first.id, emphasis, 'de', (): false => false),
  ).element;
  const b: AnnotationShape = model.createAnnotationShape(
    annotationPresetInput(second.id, emphasis, 'de', (): false => false),
  ).element;

  expect(a.description).toBe('Hervorhebung in der Quelle.');
  expect(a.properties[0]?.constraints?.[0]?.expression).toMatchObject({
    enum: ['rubricated', 'initial', 'underlined', 'italic', 'bold', 'smallCaps'],
  });
  expect(a.properties[0]?.constraints?.[0]?.id).not.toBe(b.properties[0]?.constraints?.[0]?.id);
  expect(a.ext?.['vocabularies']).toHaveLength(2);
  expect(
    annotationPresetInput(first.id, emphasis, 'en', (name: string): name is 'subType' => name === 'subType').properties,
  ).toEqual([]);
  expect(model.validate().valid).toBe(true);
});
