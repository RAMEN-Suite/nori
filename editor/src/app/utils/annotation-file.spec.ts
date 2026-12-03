import { ModelFactory, type Attribute, type Classifier, type Model } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, RamenFiles, type AnnotationShape, type RamenFile } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { type DataTypeOption } from './data-type-options';
import { importAnnotationProperties, missingAnnotationTypes, type AnnotationDefinitions } from './annotation-definitions';
import { readAnnotationFile, writeAnnotationFile } from './annotation-file';

const types: readonly DataTypeOption[] = [
  { label: 'Date', value: 'target-date' },
  { label: 'String', value: 'String' },
];

function shape(): AnnotationShape {
  const property: Attribute = ModelFactory.createAttribute({
    name: 'date',
    typeId: 'source-date',
    bounds: { lowerBound: 0, upperBound: 1 },
    description: 'A date in the source.',
    isReadOnly: true,
    isUnique: true,
    isOrdered: true,
    constraints: [{ id: 'source-rule', name: 'Known dates', language: 'enum', expression: '["1800"]' }],
  });

  return {
    id: 'source-shape',
    annotationId: 'source-node',
    type: 'sent',
    description: 'Sending action',
    ext: { source: 'local' },
    properties: [property],
    relations: [{ direction: 'incoming', relationIds: ['source-relation'], bounds: { lowerBound: 1, upperBound: 1 } }],
  };
}

it('exports a regular Core-readable RAMEN file without a custom envelope or source relationships', (): void => {
  const source: AnnotationShape = shape();
  const before: AnnotationShape = structuredClone(source);
  const file: RamenFile = writeAnnotationFile([source], (): string => 'Date');
  const models: readonly Model[] = RamenFiles.read(file);
  const restored: AnnotationDefinitions = readAnnotationFile(JSON.parse(JSON.stringify(file)));
  const draft: RamenModel = RamenModel.import(file);

  expect(models.length).toBeGreaterThan(0);
  expect(draft.validate().valid).toBe(true);
  expect(file).not.toHaveProperty('format');
  expect(file).not.toHaveProperty('version');
  expect(draft.getModel().relations).toEqual([]);
  expect(draft.getModel().classifiers.filter((item: Classifier): boolean => item.kind === 'Node')).toHaveLength(1);
  expect(draft.getAnnotationShapes()[0]?.relations).toEqual([]);
  expect(restored.annotations[0]).toMatchObject({
    type: 'sent',
    description: 'Sending action',
    properties: [
      { name: 'date', type: 'Date', description: 'A date in the source.', isReadOnly: true, isUnique: true, isOrdered: true },
    ],
  });
  expect(JSON.stringify(file)).not.toContain('source-');
  expect(source).toEqual(before);
});

it('rebinds properties to the target data types with fresh property and rule identities', (): void => {
  const source: AnnotationShape = shape();
  const definitions: AnnotationDefinitions = readAnnotationFile(writeAnnotationFile([source], (): string => 'Date'));
  const annotation: AnnotationDefinitions['annotations'][number] | undefined = definitions.annotations[0];

  if (!annotation) throw new Error('Missing fixture annotation.');

  const first: readonly Attribute[] = importAnnotationProperties(annotation, types);
  const second: readonly Attribute[] = importAnnotationProperties(annotation, types);

  expect(first[0]).toMatchObject({
    name: 'date',
    typeId: 'target-date',
    bounds: { lowerBound: 0, upperBound: 1 },
    constraints: [{ name: 'Known dates' }],
  });
  expect(first[0]?.id).not.toBe(source.properties[0]?.id);
  expect(first[0]?.id).not.toBe(second[0]?.id);
  expect(first[0]?.constraints?.[0]?.id).not.toBe(second[0]?.constraints?.[0]?.id);
});

it('reports missing and ambiguous target types without silently changing property types', (): void => {
  const annotation: AnnotationDefinitions['annotations'][number] = {
    type: 'sent',
    properties: [{ name: 'date', type: 'Date', bounds: { lowerBound: 0, upperBound: 1 } }],
  };

  expect(missingAnnotationTypes(annotation, [])).toEqual(['Date']);
  expect(missingAnnotationTypes(annotation, [...types, { label: 'Date', value: 'another-date' }])).toEqual(['Date']);
  expect((): void => {
    importAnnotationProperties(annotation, []);
  }).toThrow();
  expect(missingAnnotationTypes(annotation, types)).toEqual([]);
});

it('uses Core validation to reject broken property references and incoherent bounds', (): void => {
  const file: RamenFile = writeAnnotationFile([shape()], (): string => 'Date');
  const property: Attribute | undefined = file.annotations[0]?.properties[0];

  if (!property) throw new Error('Missing fixture property.');

  property.typeId = 'missing_type_0123456789';

  expect((): void => {
    readAnnotationFile(file);
  }).toThrow('invalidFile');
  const invalidBounds: RamenFile = writeAnnotationFile([shape()], (): string => 'Date');
  const boundsProperty: Attribute | undefined = invalidBounds.annotations[0]?.properties[0];

  if (!boundsProperty) throw new Error('Missing fixture property.');

  boundsProperty.bounds = { lowerBound: 2, upperBound: 1 };

  expect((): void => {
    readAnnotationFile(invalidBounds);
  }).toThrow('invalidFile');
});

it('rejects empty vocabularies, foreign formats and unrelated models without annotations', (): void => {
  for (const input of [
    {},
    { format: 'nori-annotations', version: 1, annotations: [] },
    RamenModel.create('No annotations').export(),
  ])
    expect((): void => {
      readAnnotationFile(input);
    }).toThrow('invalidFile');
});

it('imports regular RAMEN annotations while leaving their relationships behind', (): void => {
  const draft: RamenModel = RamenModel.create('Full model');
  const text: ReturnType<RamenModel['createNode']>['element'] = draft.createNode({
    name: 'Text',
    refines: RAMEN_ELEMENT.CONTENT,
  }).element;
  const annotation: ReturnType<RamenModel['createNode']>['element'] = draft.createNode({
    name: 'Note',
    refines: RAMEN_ELEMENT.ANNOTATION,
  }).element;
  const relation: ReturnType<RamenModel['hasAnnotation']>['element'] = draft.hasAnnotation(text, annotation).element;

  draft.createAnnotationShape({
    node: annotation,
    type: 'p',
    relations: [{ relation, direction: 'incoming', bounds: { lowerBound: 1, upperBound: 1 } }],
  });
  const imported: AnnotationDefinitions = readAnnotationFile(draft.export());

  expect(imported.annotations).toHaveLength(1);
  expect(imported.annotations[0]).not.toHaveProperty('relations');
});

it('rejects unresolved export types without dropping properties or changing the source', (): void => {
  const source: AnnotationShape = shape();

  expect((): void => {
    writeAnnotationFile([source], (): undefined => undefined);
  }).toThrow('missingTypes');
  expect(source.properties).toHaveLength(1);
});

it('rejects scoped duplicate names that cannot be mapped unambiguously to one target node', (): void => {
  const draft: RamenModel = RamenModel.create('Two annotation nodes');
  const first: ReturnType<RamenModel['createNode']>['element'] = draft.createNode({
    name: 'FirstNote',
    refines: RAMEN_ELEMENT.ANNOTATION,
  }).element;
  const second: ReturnType<RamenModel['createNode']>['element'] = draft.createNode({
    name: 'SecondNote',
    refines: RAMEN_ELEMENT.ANNOTATION,
  }).element;

  draft.createAnnotationShape({ node: first, type: 'p' });
  draft.createAnnotationShape({ node: second, type: 'p' });

  expect(draft.validate().valid).toBe(true);
  expect((): void => {
    readAnnotationFile(draft.export());
  }).toThrow('invalidFile');
});
