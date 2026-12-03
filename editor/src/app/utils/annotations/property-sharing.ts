import { DataTypes, ModelFactory, ModelRef, type Attribute, type AttributeInput, type Node } from '@ramen-suite/core/model';
import { RamenModelFormat, type RamenModel } from '@ramen-suite/core/ramen';

import { OperationError } from '../../models/operation-error';

export interface SharedAnnotationProperty {
  readonly modelId: string;
  readonly shapeId: string;
  readonly nodeId: string;
  readonly shapeName: string;
  readonly shapeDescription: string;
  readonly property: Attribute;
  readonly changed: boolean;
}
export interface AnnotationPropertySharingPlan {
  readonly properties: readonly SharedAnnotationProperty[];
  readonly signature: string;
  readonly inherited: readonly string[];
}
function qualify(reference: string, modelId: string): string {
  return ModelRef.isQualified(reference) ? reference : ModelRef.qualify(modelId, reference);
}
function appliesTo(draft: RamenModel, reference: string, owner: string, target: string, seen: Set<string> = new Set()): boolean {
  const qualified: string = qualify(reference, owner);

  if (qualified === target) return true;

  if (seen.has(qualified)) return false;

  seen.add(qualified);
  const node: Node | undefined = draft.getNode(qualified);
  const modelId: string = ModelRef.splitQualified(qualified).modelId;

  return node?.superTypes.some((parent: string): boolean => appliesTo(draft, parent, modelId, target, seen)) ?? false;
}
function definition(attribute: Attribute): string {
  return JSON.stringify({
    typeId: attribute.typeId,
    bounds: attribute.bounds,
    isKey: attribute.isKey ?? false,
    isReadOnly: attribute.isReadOnly ?? false,
    isUnique: attribute.isUnique ?? true,
    isOrdered: attribute.isOrdered ?? true,
    constraints: attribute.constraints ?? [],
    description: attribute.description ?? '',
    ext: attribute.ext ?? {},
  });
}

function qualifiedProperty(attribute: Attribute, modelId: string): Attribute {
  const builtin: boolean = Object.values(DataTypes).some(
    (type: 'String' | 'Boolean' | 'Integer' | 'Float' | 'Object'): boolean => type === attribute.typeId,
  );

  return { ...attribute, typeId: builtin ? attribute.typeId : qualify(attribute.typeId, modelId) };
}

/** Creates a shared property; requires a data type and defaults to optional single values. */
export function sharedAttributeDefinition(input: AttributeInput): Attribute {
  if (!input.typeId) throw new OperationError('editor.operationErrors.propertyTypeRequired');

  return ModelFactory.createAttribute({
    ...input,
    typeId: input.typeId,
    bounds: input.bounds ?? { lowerBound: 0, upperBound: 1 },
  });
}

/** Works out which properties an annotation type shares with related shapes and which it inherits. */
export function planAnnotationPropertySharing(
  draft: RamenModel,
  nodeId: string,
  inputs: readonly AttributeInput[],
): AnnotationPropertySharingPlan {
  const modelId: string = draft.getModel().id;
  const target: string = qualify(nodeId, modelId);
  const properties: SharedAnnotationProperty[] = [];
  const inherited: string[] = [];

  for (const model of draft.getModels()) {
    if (!RamenModelFormat.isDocument(model)) continue;

    for (const shape of model.annotations) {
      if (!appliesTo(draft, shape.annotationId, model.id, target)) {
        if (
          appliesTo(draft, target, modelId, qualify(shape.annotationId, model.id)) &&
          shape.properties.some((property: Attribute): boolean =>
            inputs.some((input: AttributeInput): boolean => input.name === property.name),
          )
        )
          inherited.push(shape.type + ' (' + model.name + ')');

        continue;
      }

      for (const property of shape.properties) {
        const input: AttributeInput | undefined = inputs.find((item: AttributeInput): boolean => item.name === property.name);

        if (!input) continue;

        const next: Attribute = qualifiedProperty(sharedAttributeDefinition(input), modelId);

        properties.push({
          modelId: model.id,
          shapeId: shape.id,
          nodeId: shape.annotationId,
          shapeName: shape.type,
          shapeDescription: shape.description ?? '',
          property,
          changed: definition(qualifiedProperty(property, model.id)) !== definition(next),
        });
      }
    }
  }

  return { properties, signature: JSON.stringify(properties), inherited };
}
