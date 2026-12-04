import {
  DataTypes,
  type Node,
  type Owned,
  type Attribute,
  type Classifier,
  type DataType,
  type Literal,
  type Model,
} from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type RamenFile } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { readProjectForEditing, type ImportedProject } from './project-import';

function makeImportFile(): RamenFile {
  const model: RamenModel = RamenModel.create('Letter Edition');
  const text: Node = model.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;

  model.createAttribute(text, { name: 'source', typeId: DataTypes.String });
  model.createAttribute(text, { name: 'sourceUrl', typeId: DataTypes.String });

  return model.export({ name: 'Test project', description: 'A project for import tests.' });
}

type Corruption = readonly [string, (file: RamenFile) => unknown, string];

const CORRUPTIONS: readonly Corruption[] = [
  [
    'a foreign format',
    (file: RamenFile): unknown => ({ ...file, $schema: 'https://example.org/other.schema.json' }),
    'home.fileErrors.format',
  ],
  ['a broken structure', (file: RamenFile): unknown => ({ ...file, classifiers: null }), 'home.fileErrors.structure'],
  [
    'a declaration without its model',
    (file: RamenFile): unknown => ({
      ...file,
      classifiers: file.classifiers.map((entry: Owned<Classifier>): RamenFile['classifiers'][number] => ({
        ...entry,
        modelId: 'missingOwnerModel',
      })),
    }),
    'home.fileErrors.missingOwner',
  ],
];

it('preserves the model and project metadata on a valid round trip', (): void => {
  const validFile: RamenFile = makeImportFile();
  const project: ImportedProject = readProjectForEditing(validFile);
  const model: RamenModel = RamenModel.load(
    project.root,
    project.models.filter((entry: Model): boolean => entry.id !== project.root.id),
  );

  expect(model.export(project.project)).toEqual(RamenModel.import(validFile).export(project.project));
});

it('opens semantic errors for repair without changing the source file', (): void => {
  const duplicateProperty: RamenFile = makeImportFile();
  const textEntry: RamenFile['classifiers'][number] | undefined = duplicateProperty.classifiers.find(
    (entry: Owned<Classifier>): boolean => entry.modelId === duplicateProperty.id && entry.name === 'Text',
  );

  if (textEntry?.kind !== 'Node' || !textEntry.attributes[1]) throw new Error('Expected two properties on Text.');

  textEntry.attributes[1].name = 'source';
  const before: unknown = structuredClone(duplicateProperty);
  const project: ImportedProject = readProjectForEditing(duplicateProperty);
  const model: RamenModel = RamenModel.load(
    project.root,
    project.models.filter((entry: Model): boolean => entry.id !== project.root.id),
  );

  expect(model.validate().valid).toBe(false);

  const text: Node | undefined = model
    .getModel()
    .classifiers.find((node: Classifier): node is Node => node.kind === 'Node' && node.name === 'Text');
  const duplicate: string | undefined = text?.attributes[1]?.id;

  if (!text || !duplicate) throw new Error('Expected the duplicate property in the fixture.');

  model.updateAttribute(text.id, duplicate, { name: 'sourceUrl' });

  expect(model.validate().valid).toBe(true);
  expect(duplicateProperty).toEqual(before);
});

it.each(CORRUPTIONS)(
  'rejects %s before anything is saved',
  (_case: string, corrupt: (file: RamenFile) => unknown, message: string): void => {
    expect((): ImportedProject => readProjectForEditing(corrupt(makeImportFile()))).toThrow(message);
  },
);

it('turns allowed values of data types into literals and keeps existing literals and their names', (): void => {
  const model: RamenModel = RamenModel.create('Letter Edition');
  const status: DataType = model.createDataType({
    name: 'Status',
    baseType: 'String',
    constraints: [
      { id: 'statusRule000001', name: 'Rules', language: 'json-schema', expression: { enum: ['draft', 'final copy'] } },
    ],
  }).element;
  const level: DataType = model.createDataType({
    name: 'Level',
    baseType: 'Integer',
    constraints: [{ id: 'levelRule0000001', name: 'Rules', language: 'json-schema', expression: { const: 3 } }],
  }).element;
  const text: DataType = model.createDataType({
    name: 'TextType',
    baseType: 'String',
    constraints: [{ id: 'textRule00000001', name: 'Rules', language: 'json-schema', expression: { enum: ['other'] } }],
  }).element;

  model.createLiteral(text.id, { name: 'final copy', literal: 'final_copy' });
  const project: ImportedProject = readProjectForEditing(model.export({ name: 'Literals', description: 'Allowed values.' }));
  const type: (id: string) => DataType | undefined = (id: string): DataType | undefined =>
    project.root.classifiers.find((entry: Classifier): entry is DataType => entry.kind === 'DataType' && entry.id === id);

  expect(type(status.id)?.literals?.map((literal: Literal): string | undefined => literal.literal)).toEqual([
    'draft',
    'final copy',
  ]);
  expect(type(status.id)?.constraints).toEqual([]);
  expect(type(level.id)?.literals?.map((literal: Literal): number | undefined => literal.value)).toEqual([3]);
  expect(type(text.id)?.literals?.map((literal: Literal): string => literal.name)).toEqual(['final copy']);
  expect(project.droppedRules).toEqual([{ owner: 'TextType', keyword: 'enum' }]);
});

it('keeps limits, moves patterns to regex and drops what Nori cannot edit', (): void => {
  const model: RamenModel = RamenModel.create('Letter Edition');
  const node: Node = model.createNode({ name: 'Letter', refines: RAMEN_ELEMENT.CONTENT }).element;

  model.createAttribute(node, {
    name: 'pages',
    typeId: DataTypes.Integer,
    constraints: [
      {
        id: 'pagesRule0000001',
        name: 'Rules',
        language: 'json-schema',
        expression: { type: 'integer', minimum: 1, multipleOf: 2, enum: [2, 4] },
        ext: { noriValueRules: 1 },
      },
    ],
  });
  model.createAttribute(node, {
    name: 'signature',
    typeId: DataTypes.String,
    constraints: [{ id: 'signatureRule001', name: 'Rules', language: 'json-schema', expression: { pattern: '^[A-Z]+$' } }],
  });
  const project: ImportedProject = readProjectForEditing(model.export({ name: 'Rules', description: 'Rule import.' }));
  const letter: Classifier | undefined = project.root.classifiers.find((entry: Classifier): boolean => entry.id === node.id);
  const attributes: readonly Attribute[] = letter?.kind === 'Node' ? letter.attributes : [];

  expect(attributes[0]?.constraints).toEqual([
    { id: 'pagesRule0000001', name: 'Rules', language: 'json-schema', expression: { minimum: 1, enum: [2, 4] } },
  ]);
  expect(attributes[1]?.constraints).toEqual([
    expect.objectContaining({ name: 'Rules', language: 'regex', expression: '^[A-Z]+$' }),
  ]);
  expect(project.droppedRules).toEqual([{ owner: 'Letter.pages', keyword: 'multipleOf' }]);
});
