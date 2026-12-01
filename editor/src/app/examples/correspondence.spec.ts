import { expect, it } from 'vitest';
import { type Node, type Relation, type Classifier, type NodeLineageItem, type Attribute } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type AnnotationShape, type AnnotationShapeRelation } from '@ramen-suite/core/ramen';

import { createCorrespondenceModel } from './correspondence';

function node(model: RamenModel, name: string): Node {
  const found: Classifier | undefined = model.getModel().classifiers.find((item: Classifier): boolean => item.name === name);

  if (found?.kind !== 'Node') throw new Error('Missing example node: ' + name);

  return found;
}

function shape(model: RamenModel, type: string): AnnotationShape {
  const found: AnnotationShape | undefined = model
    .getAnnotationShapes()
    .find((item: AnnotationShape): boolean => item.type === type);

  if (!found) throw new Error('Missing example annotation: ' + type);

  return found;
}

function relations(model: RamenModel, annotation: AnnotationShape, direction: 'incoming' | 'outgoing'): readonly Relation[] {
  return annotation.relations
    .filter((rule: AnnotationShapeRelation): boolean => rule.direction === direction)
    .flatMap((rule: AnnotationShapeRelation): Relation[] =>
      rule.relationIds.map((id: string): Relation => {
        const relation: Relation | undefined = model.getRelation(id);

        if (!relation) throw new Error('Unresolved example relationship');

        return relation;
      }),
    );
}

it('creates a valid corpus containing letters and their text with an editable annotation node', (): void => {
  const model: RamenModel = RamenModel.load(createCorrespondenceModel());

  expect(model.validate().valid).toBe(true);

  const corpus: Node = node(model, 'Corpus');
  const letter: Node = node(model, 'Letter');
  const text: Node = node(model, 'Text');
  const annotation: Node = node(model, 'Annotation');

  expect(model.getNodeLineage(corpus).some((entry: NodeLineageItem): boolean => entry.nodeId === RAMEN_ELEMENT.COLLECTION)).toBe(
    true,
  );
  expect(model.getRelations(letter, corpus)).toHaveLength(1);
  expect(model.getRelations(text, letter)).toHaveLength(1);
  expect(model.getRelations(letter, annotation)).toHaveLength(1);
  expect(text.attributes.find((attribute: Attribute): boolean => attribute.name === 'text')).toMatchObject({ typeId: 'String' });
});

it.each(['sent', 'received'])('models %s as a letter annotation with date, people and optional place', (type: string): void => {
  const model: RamenModel = RamenModel.load(createCorrespondenceModel());
  const annotation: AnnotationShape = shape(model, type);

  expect(annotation.annotationId).toBe(node(model, 'Annotation').id);
  expect(annotation.properties.find((property: Attribute): boolean => property.name === 'date')).toMatchObject({
    bounds: { lowerBound: 0, upperBound: 1 },
  });

  const dateTypeId: string | undefined = annotation.properties.find(
    (property: Attribute): boolean => property.name === 'date',
  )?.typeId;

  expect(dateTypeId && model.getDataType(dateTypeId)?.id).toBe(RAMEN_ELEMENT.DATE);

  const incoming: readonly Relation[] = relations(model, annotation, 'incoming');

  expect(incoming.map((relation: Relation): string => relation.from.nodeId)).toEqual([node(model, 'Letter').id]);
  expect(annotation.relations.find((rule: AnnotationShapeRelation): boolean => rule.direction === 'incoming')?.bounds).toEqual({
    lowerBound: 1,
    upperBound: 1,
  });

  const outgoing: readonly Relation[] = relations(model, annotation, 'outgoing');

  expect(outgoing.map((relation: Relation): string => relation.to.nodeId).sort()).toEqual(
    [node(model, 'Person').id, node(model, 'Place').id].sort(),
  );

  const people: Relation | undefined = outgoing.find(
    (relation: Relation): boolean => relation.to.nodeId === node(model, 'Person').id,
  );
  const place: Relation | undefined = outgoing.find(
    (relation: Relation): boolean => relation.to.nodeId === node(model, 'Place').id,
  );

  expect(
    annotation.relations.find((rule: AnnotationShapeRelation): boolean => rule.relationIds.includes(people?.id ?? ''))?.bounds,
  ).toEqual({
    lowerBound: 1,
    upperBound: -1,
  });
  expect(
    annotation.relations.find((rule: AnnotationShapeRelation): boolean => rule.relationIds.includes(place?.id ?? ''))?.bounds,
  ).toEqual({
    lowerBound: 0,
    upperBound: 1,
  });
});

it('keeps text annotations tied to text and gives each mention the matching target', (): void => {
  const model: RamenModel = RamenModel.load(createCorrespondenceModel());

  for (const type of ['paragraph', 'person', 'place']) {
    const annotation: AnnotationShape = shape(model, type);

    expect(relations(model, annotation, 'incoming').map((relation: Relation): string => relation.from.nodeId)).toEqual([
      node(model, 'Text').id,
    ]);

    const outgoing: readonly Relation[] = relations(model, annotation, 'outgoing');

    expect(outgoing.map((relation: Relation): string => relation.to.nodeId)).toEqual(
      type === 'paragraph' ? [] : [node(model, type === 'person' ? 'Person' : 'Place').id],
    );
  }

  const first: RamenModel = RamenModel.load(createCorrespondenceModel());

  expect(first.getModel().id).not.toBe(model.getModel().id);
  expect(first.getAnnotationShapes().map((annotation: AnnotationShape): string => annotation.id)).not.toEqual(
    model.getAnnotationShapes().map((annotation: AnnotationShape): string => annotation.id),
  );
});

it('retains corpus and annotation rules when exporting and importing the example', (): void => {
  const original: RamenModel = RamenModel.load(createCorrespondenceModel());
  const restored: RamenModel = RamenModel.import(JSON.parse(JSON.stringify(original.export())));

  expect(restored.validate().valid).toBe(true);
  expect(restored.getModel()).toEqual(original.getModel());
  expect(restored.getAnnotationShapes()).toEqual(original.getAnnotationShapes());
});
