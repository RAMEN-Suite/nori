import {
  ModelNames,
  type Attribute,
  type DataType,
  type DataTypeSuggestion,
  type Literal,
  type Model,
  type ModelChange,
} from '@ramen-suite/core/model';
import { type RamenModel, type AnnotationShape } from '@ramen-suite/core/ramen';

import { OperationError } from '../../models/operation-error';
import {
  dataTypeDefinition,
  exportDataType,
  restoreConstraints,
  sameDataType,
  type TransferDataType,
  type TransferLiteral,
} from './data-types';
import { importAnnotationProperties, type TransferAnnotation, type TransferProperty } from './definitions';
import { type DataTypeOption } from '../data-type-options';

function sameName(left: string, right: string): boolean {
  return ModelNames.foldClassifierName(left) === ModelNames.foldClassifierName(right);
}

/** Picks the bundled data types that the annotation properties refer to. */
export function requiredAnnotationTypes(
  annotation: TransferAnnotation,
  types: readonly TransferDataType[],
): readonly TransferDataType[] {
  return types.filter((type: TransferDataType): boolean =>
    annotation.properties.some((property: TransferProperty): boolean => sameName(property.type, type.name)),
  );
}

/** Names bundled data types that clash with an existing type of the same name or match several. */
export function annotationTypeConflicts(
  annotation: TransferAnnotation,
  bundled: readonly TransferDataType[],
  models: readonly Model[],
  suggestions: readonly DataTypeSuggestion[],
): readonly string[] {
  return requiredAnnotationTypes(annotation, bundled)
    .filter((type: TransferDataType): boolean => {
      const matches: readonly DataTypeSuggestion[] = suggestions.filter((item: DataTypeSuggestion): boolean =>
        sameName(item.name, type.name),
      );

      if (!matches.length) return false;

      const suggestion: DataTypeSuggestion | undefined = matches[0];
      const existing: DataType | undefined = suggestion ? dataTypeDefinition(suggestion, models) : undefined;

      return matches.length !== 1 || !existing || !sameDataType(type, exportDataType(existing));
    })
    .map((type: TransferDataType): string => type.name);
}

/** Keeps the required type definitions and their annotation in the same validated edit and undo step. */
export function applyAnnotationImport(
  draft: RamenModel,
  nodeId: string,
  annotation: TransferAnnotation,
  bundled: readonly TransferDataType[],
): ModelChange<AnnotationShape> {
  if (annotationTypeConflicts(annotation, bundled, draft.getModels(), draft.suggestDataTypes()).length)
    throw new OperationError('editor.shapes.transfer.conflictingTypes');

  for (const type of requiredAnnotationTypes(annotation, bundled)) {
    if (!draft.suggestDataTypes().some((item: DataTypeSuggestion): boolean => sameName(item.name, type.name)))
      createType(draft, type);
  }

  const options: readonly DataTypeOption[] = draft
    .suggestDataTypes()
    .map((item: DataTypeSuggestion): DataTypeOption => ({ label: item.name, value: item.ref }));
  const existing: AnnotationShape | undefined = draft
    .getAnnotationShapes()
    .find((shape: AnnotationShape): boolean => shape.annotationId === nodeId && shape.type === annotation.type);
  const properties: readonly Attribute[] = importAnnotationProperties(annotation, options).map(
    (property: Attribute): Attribute => ({
      ...property,
      id: existing?.properties.find((item: Attribute): boolean => item.name === property.name)?.id ?? property.id,
    }),
  );

  return existing
    ? draft.updateAnnotationShape(existing.id, {
        type: annotation.type,
        description: annotation.description ?? existing.description,
        properties,
        relations: [],
      })
    : draft.createAnnotationShape({
        nodeId,
        type: annotation.type,
        description: annotation.description,
        properties,
        relations: [],
      });
}

function createType(draft: RamenModel, type: TransferDataType): void {
  const created: DataType = draft.createDataType({
    name: type.name,
    description: type.description,
    baseType: type.baseType,
    constraints: restoreConstraints(type.constraints),
  }).element;

  for (const literal of type.literals ?? []) createLiteral(draft, created.id, literal);
}

function createLiteral(draft: RamenModel, typeId: string, literal: TransferLiteral): void {
  const { constraints, ...fields }: TransferLiteral = literal;
  const created: Literal = draft.createLiteral(typeId, structuredClone(fields)).element;

  if (constraints?.length) draft.updateLiteral(typeId, created.id, { constraints: restoreConstraints(constraints) });
}
