import { ModelFactory, ModelNames, type Attribute, type DataType } from '@ramen-suite/core/model';
import { type AnnotationShape } from '@ramen-suite/core/ramen';

import { OperationError } from '../../models/operation-error';
import {
  exportConstraints,
  exportDataType,
  restoreConstraints,
  sameDataType,
  type TransferConstraint,
  type TransferDataType,
} from './data-types';
import { type DataTypeOption } from '../data-type-options';

export type TransferProperty = Omit<Attribute, 'id' | 'typeId' | 'ext' | 'constraints'> & {
  readonly type: string;
  readonly constraints?: readonly TransferConstraint[];
};
export interface TransferAnnotation {
  readonly type: string;
  readonly description?: string;
  readonly properties: readonly TransferProperty[];
}
export interface AnnotationDefinitions {
  readonly dataTypes: readonly TransferDataType[];
  readonly annotations: readonly TransferAnnotation[];
}

/** Transfers declarations without model identities, annotation relationships or source extensions. */
export function annotationDefinitions(
  shapes: readonly AnnotationShape[],
  typeName: (reference: string) => string | undefined,
  customType: (reference: string) => DataType | undefined = (): undefined => undefined,
): AnnotationDefinitions {
  const dataTypes: Map<string, TransferDataType> = new Map();
  const annotations: readonly TransferAnnotation[] = shapes.map((shape: AnnotationShape): TransferAnnotation => ({
    type: shape.type,
    description: shape.description ?? '',
    properties: shape.properties.map((property: Attribute): TransferProperty => {
      const { id: _id, typeId, ext: _ext, constraints, ...fields }: Attribute = property;
      const type: string | undefined = typeName(typeId);
      const definition: DataType | undefined = customType(typeId);

      if (!type) throw new OperationError('editor.shapes.transfer.missingTypes');

      if (definition) collectDataType(dataTypes, definition);

      return { ...structuredClone(fields), type, constraints: exportConstraints(constraints) };
    }),
  }));

  return {
    annotations,
    dataTypes: [...dataTypes.values()],
  };
}

function collectDataType(types: Map<string, TransferDataType>, definition: DataType): void {
  const type: TransferDataType = exportDataType(definition);
  const key: string = ModelNames.foldClassifierName(type.name);
  const existing: TransferDataType | undefined = types.get(key);

  if (existing && !sameDataType(existing, type)) throw new OperationError('editor.shapes.transfer.conflictingTypes');

  types.set(key, type);
}

/** Lists property types of an annotation that match no single available data type by name. */
export function missingAnnotationTypes(annotation: TransferAnnotation, types: readonly DataTypeOption[]): readonly string[] {
  return [
    ...new Set(
      annotation.properties
        .filter((property: TransferProperty): boolean => !resolveType(property.type, types))
        .map((property: TransferProperty): string => property.type),
    ),
  ];
}

function resolveType(name: string, types: readonly DataTypeOption[]): string | undefined {
  const matches: readonly DataTypeOption[] = types.filter(
    (type: DataTypeOption): boolean => ModelNames.foldClassifierName(type.label) === ModelNames.foldClassifierName(name),
  );

  return matches.length === 1 ? matches[0]?.value : undefined;
}

/**
 * Creates model properties for a transferred annotation, resolving types by name.
 * Throws `editor.shapes.transfer.missingTypes` when a type cannot be resolved.
 */
export function importAnnotationProperties(
  annotation: TransferAnnotation,
  types: readonly DataTypeOption[],
): readonly Attribute[] {
  return annotation.properties.map((property: TransferProperty): Attribute => {
    const { type, constraints, ...fields }: TransferProperty = property;
    const typeId: string | undefined = resolveType(type, types);

    if (!typeId) throw new OperationError('editor.shapes.transfer.missingTypes');

    return ModelFactory.createAttribute({
      ...structuredClone(fields),
      typeId,
      constraints: restoreConstraints(constraints),
    });
  });
}
