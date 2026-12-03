import {
  buildProjectGraph,
  type Attribute,
  type Classifier,
  type DataType,
  type DataTypeSuggestion,
  type Diagnostic,
  type Model,
  type ProjectGraph,
  type ProjectGraphResult,
  type ResolvedElement,
} from '@ramen-suite/core/model';
import { RamenModel, RamenModelFormat, type AnnotationShape, type RamenModelDocument } from '@ramen-suite/core/ramen';

import { OperationError } from '../models/operation-error';
import { type AffectedProperty } from './removal-summary';
import { introducedValidationIssues } from './validation-changes';
import { type DiagnosticFormatter } from './validation-guidance';

export interface DataTypeRemovalPlan {
  readonly models: readonly Model[];
  readonly properties: readonly AffectedProperty[];
  readonly removedRules: number;
  readonly errors: readonly string[];
}

/** Prepare the complete replacement before publishing any model changes. */
export function planDataTypeRemoval(
  models: readonly Model[],
  target: DataTypeSuggestion,
  describe: DiagnosticFormatter,
): DataTypeRemovalPlan {
  const previous: ReadonlyMap<string, readonly Diagnostic[]> = modelDiagnostics(models);
  const type: DataType = editableType(models, target);
  const properties: AffectedProperty[] = [];
  const context: RemovalContext = { models, target, type, properties, describe };
  const changed: readonly Model[] = models.map((model: Model): Model => replaceTypeProperties(model, context));

  return {
    models: changed,
    properties,
    removedRules: (type.constraints?.length ?? 0) + (type.literals?.length ? 1 : 0),
    errors: [
      ...new Set(
        [...modelDiagnostics(changed)]
          .flatMap(([modelId, diagnostics]: [string, readonly Diagnostic[]]): readonly Diagnostic[] =>
            introducedValidationIssues(previous.get(modelId) ?? [], diagnostics),
          )
          .map(describe),
      ),
    ],
  };
}

interface RemovalContext {
  readonly models: readonly Model[];
  readonly target: DataTypeSuggestion;
  readonly type: DataType;
  readonly properties: AffectedProperty[];
  readonly describe: DiagnosticFormatter;
}

function replaceTypeProperties(model: Model, context: RemovalContext): Model {
  const { models, target, type, properties, describe }: RemovalContext = context;
  const result: ProjectGraphResult = buildProjectGraph({ rootModelId: model.id, models });

  if (!result.ok) throw new Error(result.diagnostics.map(describe).join('\n'));

  const replace: (attribute: Attribute, node: string, nodeId: string, shapeId?: string, shapeType?: string) => Attribute = (
    attribute: Attribute,
    node: string,
    nodeId: string,
    shapeId?: string,
    shapeType?: string,
  ): Attribute => {
    const resolved: ResolvedElement<DataType> | undefined = result.graph.resolveDataType(model.id, attribute.typeId);

    if (!resolved || resolved.modelId !== target.modelId || resolved.element.id !== target.dataTypeId) return attribute;

    if (!RamenModelFormat.isDocument(model)) throw new OperationError('editor.operationErrors.readOnlyDataType');

    properties.push({
      name: node,
      nodeId,
      property: attribute.name,
      attributeId: attribute.id,
      shapeId,
      shapeType,
      modelName: model.name,
      modelLevelIndex: models.indexOf(model),
      previousType: type.name,
      replacementType: type.baseType,
    });

    return { ...attribute, typeId: type.baseType };
  };

  return replaceProperties(model, target, replace, result.graph);
}

function modelDiagnostics(models: readonly Model[]): ReadonlyMap<string, readonly Diagnostic[]> {
  return new Map(
    models.filter(RamenModelFormat.isDocument).map((model: RamenModelDocument): readonly [string, readonly Diagnostic[]] => [
      model.id,
      RamenModel.load(
        model,
        models.filter((dependency: Model): boolean => dependency.id !== model.id),
      ).validate().diagnostics,
    ]),
  );
}

function replaceProperties(
  model: Model,
  target: DataTypeSuggestion,
  replace: (attribute: Attribute, node: string, nodeId: string, shapeId?: string, shapeType?: string) => Attribute,
  graph: ProjectGraph,
): Model {
  const classifiers: Classifier[] = model.classifiers
    .filter((item: Classifier): boolean => model.id !== target.modelId || item.id !== target.dataTypeId)
    .map((item: Classifier): Classifier =>
      item.kind === 'Node'
        ? {
            ...item,
            attributes: item.attributes.map((attribute: Attribute): Attribute => replace(attribute, item.name, item.id)),
          }
        : item,
    );
  const updated: Model = RamenModelFormat.isDocument(model)
    ? {
        ...model,
        classifiers,
        ...{
          annotations: model.annotations.map((shape: AnnotationShape): AnnotationShape => ({
            ...shape,
            properties: shape.properties.map((attribute: Attribute): Attribute =>
              replace(
                attribute,
                graph.resolveNode(model.id, shape.annotationId)?.element.name ?? shape.type,
                shape.annotationId,
                shape.id,
                shape.type,
              ),
            ),
          })),
        },
      }
    : { ...model, classifiers };

  return updated;
}

function editableType(models: readonly Model[], target: DataTypeSuggestion): DataType {
  const owner: Model | undefined = models.find((model: Model): boolean => model.id === target.modelId);
  const type: Classifier | undefined = owner?.classifiers.find(
    (item: Classifier): boolean => item.kind === 'DataType' && item.id === target.dataTypeId,
  );

  if (!RamenModelFormat.isDocument(owner) || type?.kind !== 'DataType')
    throw new OperationError('editor.operationErrors.dataTypeNotEditable');

  return type;
}
