import {
  ModelFactory,
  type Attribute,
  type Model,
  type DataTypeSuggestion,
  type Classifier,
  type DataType,
  type Node,
} from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type RamenFile, type AnnotationShape } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { exportDataType, sameDataType, type TransferDataType } from './annotation-data-types';
import { readAnnotationFile, writeAnnotationFile } from './annotation-file';
import { type AnnotationDefinitions, type TransferAnnotation } from './annotation-definitions';
import { annotationTypeConflicts, applyAnnotationImport } from './annotation-import';

const status: TransferDataType = {
  name: 'EditorialStatus',
  baseType: 'String',
  description: 'Progress of the annotation.',
  constraints: [{ name: 'Non-empty', language: 'json-schema', expression: { minLength: 1 } }],
  literals: [
    {
      name: 'Draft',
      literal: 'draft',
      description: 'Still being edited.',
      constraints: [{ name: 'Draft value', language: 'json-schema', expression: { const: 'draft' } }],
    },
  ],
};
const annotation: TransferAnnotation = {
  type: 'review',
  description: 'An editorial review.',
  properties: [
    { name: 'status', type: status.name, bounds: { lowerBound: 0, upperBound: 1 }, description: 'Editorial progress.' },
  ],
};

function target(): { draft: RamenModel; node: Node } {
  const draft: RamenModel = RamenModel.create('Target');
  const node: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  return { draft, node };
}

it('imports descriptions, enum literals and rules with fresh identities and reuses an identical type', (): void => {
  const { draft, node }: { draft: RamenModel; node: Node } = target();
  const first: AnnotationShape = applyAnnotationImport(draft, node.id, annotation, [status]).element;
  const type: DataType | undefined = draft
    .getModel()
    .classifiers.find((item: Classifier): item is DataType => item.kind === 'DataType' && item.name === status.name);

  expect(type).toBeDefined();
  expect(type && exportDataType(type)).toEqual(status);
  expect(first.properties[0]?.typeId).toBe(type?.id);
  expect(draft.validate().valid).toBe(true);
  const second: AnnotationShape = applyAnnotationImport(draft, node.id, { ...annotation, type: 'secondReview' }, [
    status,
  ]).element;

  expect(second.properties[0]?.typeId).toBe(first.properties[0]?.typeId);
  expect(draft.getModel().classifiers.filter((item: Classifier): boolean => item.kind === 'DataType')).toHaveLength(1);
  expect(first.properties[0]?.id).not.toBe(second.properties[0]?.id);
});

it('bundles each required custom type once and preserves every property without leaking identities', (): void => {
  const { draft, node }: { draft: RamenModel; node: Node } = target();
  const shape: AnnotationShape = applyAnnotationImport(draft, node.id, annotation, [status]).element;
  const type: DataType | undefined = draft
    .getModel()
    .classifiers.find((item: Classifier): item is DataType => item.kind === 'DataType');

  if (!type) throw new Error('Missing fixture type.');

  const duplicate: Attribute = ModelFactory.createAttribute({
    name: 'otherStatus',
    typeId: type.id,
    bounds: { lowerBound: 0, upperBound: 1 },
  });
  const file: RamenFile = writeAnnotationFile(
    [{ ...shape, properties: [...shape.properties, duplicate] }],
    (): string => status.name,
    (): DataType => type,
  );
  const restored: AnnotationDefinitions = readAnnotationFile(JSON.parse(JSON.stringify(file)));

  expect(file).not.toHaveProperty('format');
  expect(file).not.toHaveProperty('version');
  expect(RamenModel.import(file).validate().valid).toBe(true);
  expect(restored.dataTypes).toEqual([status]);
  expect(restored.annotations[0]?.properties).toHaveLength(2);
  expect(JSON.stringify(file)).not.toContain(type.id);
  const empty: RamenModel = RamenModel.import(
    writeAnnotationFile(
      [],
      (): undefined => undefined,
      (): DataType => type,
    ),
  );

  expect(empty.getModel().classifiers.filter((item: Classifier): boolean => item.kind === 'DataType')).toHaveLength(0);
});

it('blocks differing same-name types without changing the target', (): void => {
  const { draft, node }: { draft: RamenModel; node: Node } = target();

  draft.createDataType({ name: status.name, baseType: 'Integer' });
  const before: ReturnType<RamenModel['export']> = draft.export();

  expect(annotationTypeConflicts(annotation, [status], draft.getModels(), draft.suggestDataTypes())).toEqual([status.name]);
  expect((): void => {
    applyAnnotationImport(draft, node.id, annotation, [status]);
  }).toThrow('conflictingTypes');
  expect(draft.export()).toEqual(before);
});

it('does not equate empty literal values with omitted values and ignores object-key order and empty descriptions', (): void => {
  expect(
    sameDataType(
      { name: 'Value', baseType: 'String', literals: [{ name: 'Empty', literal: '' }] },
      { name: 'Value', baseType: 'String', literals: [{ name: 'Empty' }] },
    ),
  ).toBe(false);
  expect(
    sameDataType({ name: 'Value', baseType: 'String', constraints: [] }, { baseType: 'String', name: 'Value', description: '' }),
  ).toBe(true);
});

it('compares rule expressions without treating their contents as optional metadata', (): void => {
  const left: TransferDataType = {
    name: 'Value',
    baseType: 'String',
    constraints: [{ name: 'Rule', language: 'custom', expression: { description: '' } }],
  };
  const right: TransferDataType = { ...left, constraints: [{ name: 'Rule', language: 'custom', expression: {} }] };

  expect(sameDataType(left, right)).toBe(false);
});

it('rejects the former custom envelope instead of treating it as a RAMEN model', (): void => {
  expect((): void => {
    readAnnotationFile({ format: 'nori-annotations', version: 1, annotations: [annotation], dataTypes: [status] });
  }).toThrow('invalidFile');
});

it('does not confuse a sibling level data type with a visible type in the import target', (): void => {
  const base: RamenModel = RamenModel.create('Base');
  const sibling: RamenModel = base.createNextLevel('Sibling');

  sibling.createDataType({ name: status.name, baseType: 'Integer' });
  const draft: RamenModel = base.createNextLevel('Target');
  const node: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  const models: readonly Model[] = [...draft.getModels(), sibling.getModel()];

  expect(
    models.some((model: Model): boolean => model.classifiers.some((item: Classifier): boolean => item.name === status.name)),
  ).toBe(true);
  expect(draft.suggestDataTypes().some((type: DataTypeSuggestion): boolean => type.name === status.name)).toBe(false);
  expect(annotationTypeConflicts(annotation, [status], models, draft.suggestDataTypes())).toEqual([]);

  applyAnnotationImport(draft, node.id, annotation, [status]);

  expect(draft.validate().valid).toBe(true);
});
