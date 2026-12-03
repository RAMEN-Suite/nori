import { DataTypes, ModelRef, type Model, type Node, type Relation } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { type ModelRecord } from '../models/model-record';
import { getAffectedNodes, getAffectedRelations, getRemovedModelImpact } from './removal-summary';
import { EMPTY_VALUE_RULES, writeValueRules } from './value-rules';

function levels(models: readonly Model[]): readonly ModelRecord[] {
  return models.map((model: Model, index: number): ModelRecord => ({
    gmodel: model,
    modelId: model.id,
    projectId: 'project',
    name: model.name,
    levelIndex: index,
    revision: 1,
    createdAt: '',
    updatedAt: '',
  }));
}

it('counts local and cross-level relations and includes property rules without changing the model', (): void => {
  const base: RamenModel = RamenModel.create('Base');
  const text: Node = base.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const collection: Node = base.createNode({ name: 'Collection', refines: RAMEN_ELEMENT.COLLECTION }).element;

  base.createAttribute(text, {
    name: 'title',
    typeId: DataTypes.String,
    constraints: writeValueRules([], { ...EMPTY_VALUE_RULES, hasRange: true, maximum: 20 }, 'String', 'Length'),
  });
  base.partOf(text, collection);
  const child: RamenModel = base.createNextLevel('Edition');
  const witness: Node = child.createNode({ name: 'Witness', refines: collection.id }).element;

  child.partOf(text.id, witness);
  const models: readonly Model[] = child.getModels();
  const before: readonly Model[] = structuredClone(models);
  const records: readonly ModelRecord[] = levels(models);

  expect(getAffectedNodes(models, { nodes: [{ modelId: base.getModel().id, elementId: text.id }] }, records)).toEqual([
    {
      name: 'Text',
      relationshipCount: 2,
      propertyCount: 1,
      constraintCount: 1,
      modelName: 'Base',
      modelLevelIndex: records.find((item: ModelRecord): boolean => item.modelId === base.getModel().id)?.levelIndex,
      location: {
        projectId: 'project',
        levelIndex: records.find((item: ModelRecord): boolean => item.modelId === base.getModel().id)?.levelIndex,
        nodeId: text.id,
      },
    },
  ]);
  expect(child.getModels()).toEqual(before);
});

it('resolves qualified relation endpoints and preserves an editable relation location', (): void => {
  const base: RamenModel = RamenModel.create('Base');
  const text: Node = base.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const collection: Node = base.createNode({ name: 'Collection', refines: RAMEN_ELEMENT.COLLECTION }).element;

  base.partOf(text, collection);
  const child: RamenModel = base.createNextLevel('Edition');
  const witness: Node = child.createNode({ name: 'Witness', refines: collection.id }).element;
  const relation: Relation = child.partOf(ModelRef.qualify(base.getModel().id, text.id), witness).element;
  const models: readonly Model[] = child.getModels();

  expect(
    getAffectedRelations(models, { relations: [{ modelId: child.getModel().id, elementId: relation.id }] }, levels(models)),
  ).toEqual([
    expect.objectContaining({
      name: 'PART_OF',
      from: 'Text',
      to: 'Witness',
      constraintCount: 0,
      modelName: 'Edition',
      location: {
        projectId: 'project',
        levelIndex: models.findIndex((model: Model): boolean => model.id === child.getModel().id),
        relationId: relation.id,
        nodeId: relation.from.nodeId,
      },
    }),
  ]);
});

it('lists only removed levels and their contents, excluding the selected level from the dependant-level list', (): void => {
  const base: RamenModel = RamenModel.create('Base');
  const text: Node = base.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const child: RamenModel = base.createNextLevel('Edition');

  child.createNode({ name: 'Passage', refines: text.id });
  const models: readonly Model[] = child.getModels();
  const impact: ReturnType<typeof getRemovedModelImpact> = getRemovedModelImpact(
    models,
    [base.getModel(), child.getModel()],
    levels(models),
    base.getModel().id,
  );

  expect(impact.affectedLevels).toEqual([expect.objectContaining({ modelName: 'Edition', nodeCount: 1, relationCount: 0 })]);
  expect(impact.affectedNodes.map((node: { name: string }): string => node.name).sort()).toEqual(['Passage', 'Text']);
  expect(impact.affectedRelations).toEqual([]);
});

it('keeps unresolved preview entries readable without inventing navigation targets', (): void => {
  expect(getAffectedNodes([], { nodes: [{ modelId: 'missing', elementId: 'node' }] }, [])).toEqual([
    {
      name: 'node',
      relationshipCount: 0,
      propertyCount: 0,
      constraintCount: 0,
      modelName: '',
      modelLevelIndex: null,
      location: undefined,
    },
  ]);
  expect(getAffectedRelations([], { relations: [{ modelId: 'missing', elementId: 'edge' }] }, [])).toEqual([
    { name: 'edge', from: '', to: '', constraintCount: 0, modelName: '', modelLevelIndex: null, location: undefined },
  ]);
});
