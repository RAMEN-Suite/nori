import { ModelRef, type DataType, type DataTypeSuggestion, type Model, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';
import { catalogueDataTypes, dataTypeUsages } from './data-type-catalogue';

it('includes types from every level and keeps their qualified identities', (): void => {
  const base: RamenModel = RamenModel.create('Base');
  const first: DataType = base.createDataType({ name: 'Code', baseType: 'String' }).element;
  const child: RamenModel = base.createNextLevel('Edition');
  const second: DataType = child.createDataType({ name: 'Code', baseType: 'Integer' }).element;
  const types: readonly DataTypeSuggestion[] = catalogueDataTypes(child.getModels());
  expect(
    types.find((type: DataTypeSuggestion): boolean => type.ref === ModelRef.qualify(base.getModel().id, first.id))?.baseType,
  ).toBe('String');
  expect(
    types.find((type: DataTypeSuggestion): boolean => type.ref === ModelRef.qualify(child.getModel().id, second.id))?.baseType,
  ).toBe('Integer');
  expect(types.filter((type: DataTypeSuggestion): boolean => !type.modelId)).toHaveLength(5);
});

it('finds local and imported property usages without confusing equally named types', (): void => {
  const base: RamenModel = RamenModel.create('Base');
  const first: DataType = base.createDataType({ name: 'Code', baseType: 'String' }).element;
  const node: Node = base.createNode({ name: 'BaseText', refines: RAMEN_ELEMENT.CONTENT }).element;
  base.createAttribute(node.id, { name: 'code', typeId: first.id });
  const child: RamenModel = base.createNextLevel('Edition');
  const other: DataType = child.createDataType({ name: 'Code', baseType: 'String' }).element;
  const refined: Node = child.createNode({ name: 'LetterText', refines: ModelRef.qualify(base.getModel().id, node.id) }).element;
  child.createAttribute(refined.id, { name: 'importedCode', typeId: ModelRef.qualify(base.getModel().id, first.id) });
  child.createAttribute(refined.id, { name: 'localCode', typeId: other.id });
  const models: readonly Model[] = child.getModels();
  const type: DataTypeSuggestion | undefined = catalogueDataTypes(models).find(
    (entry: DataTypeSuggestion): boolean => entry.dataTypeId === first.id,
  );
  if (!type) throw new Error('Type missing');
  expect(dataTypeUsages(models, type)).toEqual([
    { model: 'Base', node: 'BaseText', property: 'code' },
    { model: 'Edition', node: 'LetterText', property: 'importedCode' },
  ]);
});

it('includes properties owned by RAMEN annotation shapes in the deletion impact', (): void => {
  const level: RamenModel = RamenModel.create('Edition');
  const type: DataType = level.createDataType({ name: 'Code', baseType: 'String' }).element;
  const annotation: Node = level.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  level.createAnnotationShape({ node: annotation, type: 'Comment', properties: [{ name: 'code', typeId: type.id }] });
  const models: readonly Model[] = level.getModels();
  const suggestion: DataTypeSuggestion | undefined = catalogueDataTypes(models).find(
    (entry: DataTypeSuggestion): boolean => entry.dataTypeId === type.id,
  );
  if (!suggestion) throw new Error('Type missing');
  expect(dataTypeUsages(models, suggestion)).toEqual([{ model: 'Edition', node: 'Note [Comment]', property: 'code' }]);
});
