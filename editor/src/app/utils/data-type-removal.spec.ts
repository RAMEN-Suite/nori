import { ModelRef, type DataType, type DataTypeSuggestion, type Model, type Node, type Attribute } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { planDataTypeRemoval, type DataTypeRemovalPlan } from './data-type-removal';
import { EMPTY_VALUE_RULES, writeValueRules } from './value-rules';

it('previews exact property replacements and lost rules without changing the original models', (): void => {
  const base: RamenModel = RamenModel.create('Base');
  const type: DataType = base.createDataType({
    name: 'Code',
    baseType: 'String',
    constraints: writeValueRules([], { ...EMPTY_VALUE_RULES, hasRange: true, maximum: 20 }, 'String', 'Length'),
  }).element;
  const child: RamenModel = base.createNextLevel('Edition');
  const localType: DataType = child.createDataType({ name: 'LocalCode', baseType: 'Integer' }).element;
  const node: Node = child.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;

  child.createAttribute(node, { name: 'imported', typeId: ModelRef.qualify(base.getModel().id, type.id) });
  child.createAttribute(node, { name: 'local', typeId: localType.id });
  const models: readonly Model[] = child.getModels();
  const target: DataTypeSuggestion = typeReference(base, type);

  const plan: DataTypeRemovalPlan = planDataTypeRemoval(models, target);

  expect(plan.errors).toEqual([]);
  expect(plan.properties).toEqual([
    expect.objectContaining({
      name: 'Text',
      property: 'imported',
      attributeId: child.getNode(node.id)?.attributes[0]?.id,
      nodeId: node.id,
      modelName: 'Edition',
      previousType: 'Code',
      replacementType: 'String',
    }),
  ]);
  expect(plan.removedRules).toBe(1);
  expect(child.getModels()).toEqual(models);

  const first: Model | undefined = plan.models.find((model: Model): boolean => model.id === child.getModel().id);

  if (!first) throw new Error('Root missing');

  const updated: RamenModel = RamenModel.load(
    first,
    plan.models.filter((model: Model): boolean => model.id !== first.id),
  );

  expect(updated.getNode(node.id)?.attributes.map((attribute: Attribute): string => attribute.typeId)).toEqual([
    'String',
    localType.id,
  ]);
});

function typeReference(level: RamenModel, type: DataType): DataTypeSuggestion {
  return {
    ref: ModelRef.qualify(level.getModel().id, type.id),
    modelId: level.getModel().id,
    dataTypeId: type.id,
    name: type.name,
    baseType: type.baseType,
  };
}
