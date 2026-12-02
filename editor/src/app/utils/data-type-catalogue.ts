import { RamenModelFormat, type AnnotationShape } from '@ramen-suite/core/ramen';
import {
  DataTypes,
  ModelRef,
  ModelValidator,
  type DataTypeSuggestion,
  type Model,
  type ProjectValidationResult,
  type ResolvedElement,
  type DataType,
  type BuiltinType,
  type Attribute,
  type ProjectGraph,
  type Classifier,
} from '@ramen-suite/core/model';

import { type DiagnosticFormatter } from './validation-guidance';

export interface DataTypeUsage {
  readonly model: string;
  readonly node: string;
  readonly property: string;
}

/** Qualified identities keep equal type names in different levels distinct. */
export function catalogueDataTypes(models: readonly Model[]): readonly DataTypeSuggestion[] {
  return [
    ...Object.values(DataTypes).map((type: BuiltinType): DataTypeSuggestion => ({
      ref: type,
      dataTypeId: type,
      name: type,
      baseType: type,
    })),
    ...models.flatMap((model: Model): DataTypeSuggestion[] =>
      model.classifiers.flatMap((type: Classifier): DataTypeSuggestion[] =>
        type.kind === 'DataType'
          ? [
              {
                modelId: model.id,
                dataTypeId: type.id,
                ref: ModelRef.qualify(model.id, type.id),
                name: type.name,
                baseType: type.baseType,
              },
            ]
          : [],
      ),
    ),
  ];
}

/** Resolve property references through Core, including local and imported types. */
export function dataTypeUsages(
  models: readonly Model[],
  type: DataTypeSuggestion,
  describe: DiagnosticFormatter,
): readonly DataTypeUsage[] {
  if (!type.modelId) return [];

  const usages: DataTypeUsage[] = [];
  const validator: ModelValidator = new ModelValidator();

  for (const model of models) {
    const result: ProjectValidationResult = validator.validateModels(model.id, models);

    if (!result.valid) throw new Error(result.diagnostics.map(describe).join('\n'));

    for (const entry of propertyDeclarations(model, result.graph)) {
      const resolved: ResolvedElement<DataType> | undefined = result.graph.resolveDataType(model.id, entry.property.typeId);

      if (resolved?.modelId === type.modelId && resolved.element.id === type.dataTypeId)
        usages.push({ model: model.name, node: entry.node, property: entry.property.name });
    }
  }

  return usages.sort((a: DataTypeUsage, b: DataTypeUsage): number =>
    `${a.model}.${a.node}.${a.property}`.localeCompare(`${b.model}.${b.node}.${b.property}`),
  );
}

interface PropertyDeclaration {
  readonly node: string;
  readonly property: Attribute;
}

function propertyDeclarations(model: Model, graph: ProjectGraph): readonly PropertyDeclaration[] {
  const nodes: PropertyDeclaration[] = model.classifiers.flatMap((node: Classifier): PropertyDeclaration[] =>
    node.kind === 'Node'
      ? node.attributes.map((property: Attribute): PropertyDeclaration => ({ node: node.name, property }))
      : [],
  );

  if (!RamenModelFormat.isDocument(model)) return nodes;

  const shapes: PropertyDeclaration[] = model.annotations.flatMap((shape: AnnotationShape): PropertyDeclaration[] =>
    shape.properties.map((property: Attribute): PropertyDeclaration => ({
      node: `${graph.resolveNode(model.id, shape.annotationId)?.element.name ?? shape.annotationId} [${shape.type}]`,
      property,
    })),
  );

  return [...nodes, ...shapes];
}
