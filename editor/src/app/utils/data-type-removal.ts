import {
  buildProjectGraph,
  type Attribute,
  type BuiltinType,
  type Classifier,
  type Constraint,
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
import { hasValueRules } from './value-rules';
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
  const type: DataType = editableType(models, target);
  const properties: AffectedProperty[] = [];
  const context: RemovalContext = { models, target, type, properties, describe };
  const changed: readonly Model[] = models.map((model: Model): Model =>
    rewriteModel(
      model,
      context,
      (): null => null,
      (attribute: Attribute): Attribute => ({ ...attribute, typeId: type.baseType }),
    ),
  );

  return {
    models: changed,
    properties,
    removedRules: (type.constraints?.length ?? 0) + (type.literals?.length ? 1 : 0),
    errors: introducedErrors(models, changed, describe),
  };
}

export interface DataTypeBaseChangePlan {
  readonly models: readonly Model[];
  readonly properties: readonly AffectedProperty[];
  readonly errors: readonly string[];
}

/** A new stored type drops the type's own rules and allowed values, and the value rules of every property using it. */
export function planDataTypeBaseChange(
  models: readonly Model[],
  target: DataTypeSuggestion,
  baseType: BuiltinType,
  describe: DiagnosticFormatter,
): DataTypeBaseChangePlan {
  const type: DataType = editableType(models, target);
  const properties: AffectedProperty[] = [];
  const context: RemovalContext = { models, target, type, properties, describe, onlyRules: true };
  const changed: readonly Model[] = models.map((model: Model): Model =>
    rewriteModel(
      model,
      context,
      ({ literals: _literals, ...rest }: DataType): DataType => ({ ...rest, baseType, constraints: [] }),
      withoutValueRules,
      baseType,
    ),
  );

  return { models: changed, properties, errors: introducedErrors(models, changed, describe) };
}

function withoutValueRules(attribute: Attribute): Attribute {
  const { constraints, ...rest }: Attribute = attribute;
  const kept: Constraint[] = (constraints ?? []).filter(
    (rule: Constraint): boolean => rule.language !== 'json-schema' && rule.language !== 'regex',
  );

  return kept.length ? { ...rest, constraints: kept } : rest;
}

function introducedErrors(models: readonly Model[], changed: readonly Model[], describe: DiagnosticFormatter): readonly string[] {
  const previous: ReadonlyMap<string, readonly Diagnostic[]> = modelDiagnostics(models);

  return [
    ...new Set(
      [...modelDiagnostics(changed)]
        .flatMap(([modelId, diagnostics]: [string, readonly Diagnostic[]]): readonly Diagnostic[] =>
          introducedValidationIssues(previous.get(modelId) ?? [], diagnostics),
        )
        .map(describe),
    ),
  ];
}

interface RemovalContext {
  readonly models: readonly Model[];
  readonly target: DataTypeSuggestion;
  readonly type: DataType;
  readonly properties: AffectedProperty[];
  readonly describe: DiagnosticFormatter;
  readonly onlyRules?: boolean;
}

function rewriteModel(
  model: Model,
  context: RemovalContext,
  rewriteType: (type: DataType) => DataType | null,
  rewriteProperty: (attribute: Attribute) => Attribute,
  replacementType?: string,
): Model {
  const { models, target, type, properties, describe, onlyRules }: RemovalContext = context;
  const result: ProjectGraphResult = buildProjectGraph({ rootModelId: model.id, models });

  if (!result.ok) throw new Error(result.diagnostics.map(describe).join('\n'));

  const replace: PropertyRewrite = (
    attribute: Attribute,
    node: string,
    nodeId: string,
    shapeId?: string,
    shapeType?: string,
  ): Attribute => {
    const resolved: ResolvedElement<DataType> | undefined = result.graph.resolveDataType(model.id, attribute.typeId);

    if (!resolved || resolved.modelId !== target.modelId || resolved.element.id !== target.dataTypeId) return attribute;

    if (onlyRules && !hasValueRules(attribute.constraints ?? [])) return attribute;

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
      replacementType: replacementType ?? type.baseType,
    });

    return rewriteProperty(attribute);
  };

  return replaceProperties(model, target, rewriteType, replace, result.graph);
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

type PropertyRewrite = (attribute: Attribute, node: string, nodeId: string, shapeId?: string, shapeType?: string) => Attribute;

function rewriteClassifier(
  item: Classifier,
  owned: boolean,
  rewriteType: (type: DataType) => DataType | null,
  replace: PropertyRewrite,
): Classifier[] {
  if (item.kind === 'DataType' && owned) {
    const rewritten: DataType | null = rewriteType(item);

    return rewritten ? [rewritten] : [];
  }

  return item.kind === 'Node'
    ? [{ ...item, attributes: item.attributes.map((attribute: Attribute): Attribute => replace(attribute, item.name, item.id)) }]
    : [item];
}

function replaceProperties(
  model: Model,
  target: DataTypeSuggestion,
  rewriteType: (type: DataType) => DataType | null,
  replace: PropertyRewrite,
  graph: ProjectGraph,
): Model {
  const classifiers: Classifier[] = model.classifiers.flatMap((item: Classifier): Classifier[] =>
    rewriteClassifier(item, model.id === target.modelId && item.id === target.dataTypeId, rewriteType, replace),
  );

  if (!RamenModelFormat.isDocument(model)) return { ...model, classifiers };

  const annotations: AnnotationShape[] = model.annotations.map((shape: AnnotationShape): AnnotationShape => ({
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
  }));

  return { ...model, classifiers, ...{ annotations } };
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
