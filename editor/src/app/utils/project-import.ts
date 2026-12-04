import { type Model, type ProjectMetadata, type Owned, type Classifier, type Relation } from '@ramen-suite/core/model';
import { RamenModelFormat, type RamenFile, type AnnotationShape } from '@ramen-suite/core/ramen';
import fileSchema from '@ramen-suite/core/schemas/ramen-file.schema.json';
import { compileSchema, type SchemaNode } from 'json-schema-library';

import { OperationError } from '../models/operation-error';
import { orderModelsByImports } from './model-order';
import { normaliseClassifier, normaliseRelation, normaliseShape, type DroppedRule } from './rule-import';

export interface ImportedProject {
  readonly root: Model;
  readonly models: readonly Model[];
  readonly project: ProjectMetadata | undefined;
  readonly droppedRules: readonly DroppedRule[];
}

/** File errors prevent safe reconstruction; semantic findings belong to the editor's validation UI. */
export class ProjectImportError extends OperationError {}

const schema: SchemaNode = compileSchema(fileSchema);

function assertFile(input: unknown): asserts input is RamenFile {
  if (typeof input !== 'object' || input === null || !('$schema' in input) || input.$schema !== fileSchema.$id) {
    throw new ProjectImportError('home.fileErrors.format');
  }

  const result: ReturnType<SchemaNode['validate']> = schema.validate(input);

  if (!result.valid) {
    throw new ProjectImportError('home.fileErrors.structure', { cause: result.errors });
  }
}

function restoreModels(file: RamenFile, dropped: DroppedRule[]): Map<string, Model> {
  const models: Map<string, Model> = new Map();

  for (const header of file.models) {
    if (models.has(header.id)) throw new ProjectImportError('home.fileErrors.duplicateModel');

    const model: Model = { ...header, classifiers: [], relations: [] };

    if (RamenModelFormat.isDocument(model)) model.annotations = [];

    models.set(model.id, model);
  }

  for (const entry of file.classifiers) {
    const { modelId, ...classifier }: Owned<Classifier> = entry;

    requireOwner(models, modelId).classifiers.push(normaliseClassifier(classifier, dropped));
  }

  for (const entry of file.relations) {
    const { modelId, ...relation }: Owned<Relation> = entry;

    requireOwner(models, modelId).relations.push(normaliseRelation(relation, dropped));
  }

  for (const entry of file.annotations) {
    const { modelId, ...annotation }: Owned<AnnotationShape> = entry;
    const owner: Model = requireOwner(models, modelId);

    if (!RamenModelFormat.isDocument(owner)) throw new ProjectImportError('home.fileErrors.annotationOwner');

    owner.annotations = [...owner.annotations, normaliseShape(annotation, dropped)];
  }

  return models;
}

function requireOwner(models: ReadonlyMap<string, Model>, id: string): Model {
  const owner: Model | undefined = models.get(id);

  if (!owner) throw new ProjectImportError('home.fileErrors.missingOwner');

  return owner;
}

/** Uses Core's published transport schema without requiring semantic validity or fabricating missing dependencies. */
export function readProjectForEditing(input: unknown): ImportedProject {
  assertFile(input);
  const file: RamenFile = structuredClone(input);
  const droppedRules: DroppedRule[] = [];
  const models: Map<string, Model> = restoreModels(file, droppedRules);
  const root: Model = requireOwner(models, file.id);

  if (!RamenModelFormat.isDocument(root)) throw new ProjectImportError('home.fileErrors.projectRequired');

  let ordered: Model[];

  try {
    ordered = orderModelsByImports([...models.values()]);
  } catch {
    throw new ProjectImportError('home.fileErrors.cycle');
  }

  return { root, models: ordered, project: file.project, droppedRules };
}
