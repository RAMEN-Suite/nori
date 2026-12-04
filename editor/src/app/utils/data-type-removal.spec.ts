import {
  ModelRef,
  type Classifier,
  type Attribute,
  type Diagnostic,
  type DataType,
  type DataTypeSuggestion,
  type Model,
  type Node,
} from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type AnnotationShape } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import {
  planDataTypeBaseChange,
  planDataTypeRemoval,
  type DataTypeBaseChangePlan,
  type DataTypeRemovalPlan,
} from './data-type-removal';
import { type AffectedProperty } from './removal-summary';
import { EMPTY_VALUE_RULES, hasValueRules, writeValueRules } from './value-rules';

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

  const plan: DataTypeRemovalPlan = planDataTypeRemoval(models, target, (issue: Diagnostic): string => issue.code);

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

interface RuleFixture {
  readonly base: RamenModel;
  readonly child: RamenModel;
  readonly type: DataType;
  readonly node: Node;
}

function ruleFixture(): RuleFixture {
  const base: RamenModel = RamenModel.create('Base');
  const type: DataType = base.createDataType({
    name: 'Code',
    baseType: 'String',
    constraints: writeValueRules([], { ...EMPTY_VALUE_RULES, hasRange: true, maximum: 20 }, 'String', 'Length'),
  }).element;

  base.createLiteral(type.id, { name: 'Draft', literal: 'draft' });
  const child: RamenModel = base.createNextLevel('Edition');
  const node: Node = child.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const reference: string = ModelRef.qualify(base.getModel().id, type.id);

  child.createAttribute(node, {
    name: 'limited',
    typeId: reference,
    constraints: writeValueRules([], { ...EMPTY_VALUE_RULES, pattern: '^[A-Z]+$' }, 'String', 'Pattern'),
  });
  child.createAttribute(node, { name: 'plain', typeId: reference });
  child.createAnnotationShape({
    node: child.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element,
    type: 'Comment',
    properties: [
      {
        name: 'code',
        typeId: reference,
        constraints: writeValueRules([], { ...EMPTY_VALUE_RULES, hasRange: true, minimum: 2 }, 'String', 'Length'),
      },
    ],
  });

  return { base, child, type, node };
}

it('changes the stored type and removes the value rules of the type and of every property using it', (): void => {
  const { base, child, type, node }: RuleFixture = ruleFixture();
  const models: readonly Model[] = child.getModels();
  const plan: DataTypeBaseChangePlan = planDataTypeBaseChange(
    models,
    typeReference(base, type),
    'Integer',
    (issue: Diagnostic): string => issue.code,
  );

  expect(plan.errors).toEqual([]);
  expect(plan.properties.map((property: AffectedProperty): string => `${property.name}.${property.property}`)).toEqual([
    'Text.limited',
    'Note.code',
  ]);
  expect(child.getModels()).toEqual(models);

  const changedType: Classifier | undefined = plan.models
    .find((model: Model): boolean => model.id === base.getModel().id)
    ?.classifiers.find((item: Classifier): boolean => item.id === type.id);

  expect(changedType).toEqual(expect.objectContaining({ baseType: 'Integer', constraints: [] }));
  expect(changedType?.kind === 'DataType' ? changedType.literals : 'missing').toBeUndefined();

  const updated: RamenModel = RamenModel.load(
    plan.models.find((model: Model): boolean => model.id === child.getModel().id) ?? child.getModel(),
    plan.models.filter((model: Model): boolean => model.id !== child.getModel().id),
  );
  const properties: readonly Attribute[] = [
    ...(updated.getNode(node.id)?.attributes ?? []),
    ...updated.getModel().annotations.flatMap((shape: AnnotationShape): readonly Attribute[] => shape.properties),
  ];

  expect(properties.map((attribute: Attribute): boolean => hasValueRules(attribute.constraints ?? []))).toEqual([
    false,
    false,
    false,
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

it('keeps existing model errors from blocking removal of an unused type', (): void => {
  const draft: RamenModel = RamenModel.create('Edition');
  const type: DataType = draft.createDataType({ name: 'Code', baseType: 'String' }).element;
  const node: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const attribute: Attribute = draft.createAttribute(node, { name: 'title', typeId: 'String' }).element;
  const models: readonly Model[] = draft.getModels();
  const owner: Model | undefined = models.find((model: Model): boolean => model.id === draft.getModel().id);
  const declaration: Node | undefined = owner?.classifiers.find(
    (item: Classifier): item is Node => item.kind === 'Node' && item.id === node.id,
  );

  if (!declaration) throw new Error('Missing Text fixture.');

  declaration.attributes.push({ ...attribute, id: 'DuplicateProp0001' });

  const plan: DataTypeRemovalPlan = planDataTypeRemoval(
    models,
    typeReference(draft, type),
    (issue: Diagnostic): string => issue.code,
  );

  expect(plan.errors).toEqual([]);
  expect(
    plan.models
      .find((model: Model): boolean => model.id === owner?.id)
      ?.classifiers.some((item: Classifier): boolean => item.id === type.id),
  ).toBe(false);
  expect(declaration.attributes).toHaveLength(2);
});

interface InvalidRemovalFixture {
  readonly models: readonly Model[];
  readonly target: DataTypeSuggestion;
  readonly nodeId: string;
}

function invalidRemovalFixture(used: boolean, reserved: boolean): InvalidRemovalFixture {
  const draft: RamenModel = RamenModel.create('Edition');
  const type: DataType = draft.createDataType({ name: 'EditorialStatus', baseType: 'String' }).element;
  const node: Node = draft.createNode({ name: 'Letter', refines: RAMEN_ELEMENT.CONTENT }).element;
  const property: Attribute = draft.createAttribute(node, { name: 'status', typeId: used ? type.id : 'String' }).element;
  const models: readonly Model[] = draft.getModels();
  const owner: Model | undefined = models.find((model: Model): boolean => model.id === draft.getModel().id);
  const declaration: Node | undefined = owner?.classifiers.find(
    (item: Classifier): item is Node => item.kind === 'Node' && item.id === node.id,
  );
  const localType: Classifier | undefined = owner?.classifiers.find((item: Classifier): boolean => item.id === type.id);

  if (!declaration || !localType) throw new Error('Missing removal fixture.');

  declaration.attributes.push({ ...property, id: 'DuplicateProp0001', bounds: { lowerBound: 3, upperBound: 1 } });

  if (reserved) localType.name = 'String';

  return { models, target: { ...typeReference(draft, type), name: localType.name }, nodeId: node.id };
}

it.each([
  [false, false],
  [true, false],
  [false, true],
  [true, true],
])('previews removal from an invalid model (used: %s, reserved name: %s)', (used: boolean, reserved: boolean): void => {
  const { models, target, nodeId }: InvalidRemovalFixture = invalidRemovalFixture(used, reserved);
  const before: readonly Model[] = structuredClone(models);
  const plan: DataTypeRemovalPlan = planDataTypeRemoval(models, target, (issue: Diagnostic): string => issue.code);
  const owner: Model | undefined = plan.models.find((model: Model): boolean => model.id === target.modelId);
  const node: Node | undefined = owner?.classifiers.find(
    (item: Classifier): item is Node => item.kind === 'Node' && item.id === nodeId,
  );

  expect(plan.errors).toEqual([]);
  expect(plan.properties).toHaveLength(used ? 2 : 0);
  expect(owner?.classifiers.some((item: Classifier): boolean => item.id === target.dataTypeId)).toBe(false);
  expect(node?.attributes.map((attribute: Attribute): string => attribute.typeId)).toEqual(['String', 'String']);
  expect(node?.attributes[1]?.bounds).toEqual({ lowerBound: 3, upperBound: 1 });
  expect(models).toEqual(before);
});

it('allows removal of the last generic error to reveal existing annotation errors', (): void => {
  const draft: RamenModel = RamenModel.create('Edition');
  const type: DataType = draft.createDataType({ name: 'Code', baseType: 'String' }).element;
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  draft.createAnnotationShape({ node: note, type: 'p' });
  const duplicate: AnnotationShape = draft.createAnnotationShape({ node: note, type: 'q' }).element;

  draft.updateAnnotationShape(duplicate.id, { type: 'p' });
  const models: readonly Model[] = draft.getModels();
  const owner: Model | undefined = models.find((model: Model): boolean => model.id === draft.getModel().id);
  const declaration: Classifier | undefined = owner?.classifiers.find((item: Classifier): boolean => item.id === type.id);

  if (!declaration) throw new Error('Missing Code fixture.');

  declaration.name = 'String';
  const plan: DataTypeRemovalPlan = planDataTypeRemoval(
    models,
    typeReference(draft, type),
    (issue: Diagnostic): string => issue.code,
  );

  expect(plan.errors).toEqual([]);
  const restored: Model | undefined = plan.models.find((model: Model): boolean => model.id === owner?.id);

  if (!restored) throw new Error('Missing repaired model.');

  expect(
    RamenModel.load(
      restored,
      plan.models.filter((model: Model): boolean => model.id !== restored.id),
    )
      .validate()
      .diagnostics.map((issue: Diagnostic): string => issue.code),
  ).toContain('RAMEN_ANNOTATION_TYPE_DUPLICATE');
});
