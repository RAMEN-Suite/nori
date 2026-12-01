import {
  ModelValidator,
  type Attribute,
  type DataTypeSuggestion,
  type Model,
  type Classifier,
  type ProjectValidationResult,
  type ResolvedElement,
  type DataType,
  type ProjectGraph,
  type Diagnostic,
} from '@ramen-suite/core/model';
import { RamenModel, RamenModelFormat, type RamenModelDocument, type AnnotationShape } from '@ramen-suite/core/ramen';

import { type AffectedProperty } from './removal-summary';

export interface DataTypeRemovalPlan {
  readonly models: readonly Model[];
  readonly properties: readonly AffectedProperty[];
  readonly removedRules: number;
  readonly errors: readonly string[];
}

/** Prepare the complete replacement before publishing any model changes. */
export function planDataTypeRemoval(models: readonly Model[], target: DataTypeSuggestion): DataTypeRemovalPlan {
  const type: DataType = editableType(models, target);
  const properties: AffectedProperty[] = [];
  const validator: ModelValidator = new ModelValidator();
  const changed: readonly Model[] = models.map((model: Model): Model => {
    const result: ProjectValidationResult = validator.validateModels(model.id, models);

    if (!result.valid) throw new Error(result.diagnostics.map((issue: Diagnostic): string => issue.message).join('\n'));

    const replace: (attribute: Attribute, node: string, nodeId: string, shapeId?: string, shapeType?: string) => Attribute = (
      attribute: Attribute,
      node: string,
      nodeId: string,
      shapeId?: string,
      shapeType?: string,
    ): Attribute => {
      const resolved: ResolvedElement<DataType> | undefined = result.graph.resolveDataType(model.id, attribute.typeId);

      if (!resolved || resolved.modelId !== target.modelId || resolved.element.id !== target.dataTypeId) return attribute;

      if (!RamenModelFormat.isDocument(model)) throw new Error('A read-only model uses this data type.');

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
  });

  return {
    models: changed,
    properties,
    removedRules: (type.constraints?.length ?? 0) + (type.literals?.length ? 1 : 0),
    errors: validationErrors(changed),
  };
}

function validationErrors(models: readonly Model[]): readonly string[] {
  return [
    ...new Set(
      models.filter(RamenModelFormat.isDocument).flatMap((model: RamenModelDocument): string[] =>
        RamenModel.load(
          model,
          models.filter((dependency: Model): boolean => dependency.id !== model.id),
        )
          .validate()
          .diagnostics.filter((issue: Diagnostic): boolean => issue.severity === 'error')
          .map((issue: Diagnostic): string => issue.message),
      ),
    ),
  ];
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

  if (!RamenModelFormat.isDocument(owner) || type?.kind !== 'DataType') throw new Error('Data type is not editable.');

  return type;
}
