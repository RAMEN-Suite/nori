import {
  ModelFactory,
  type Constraint,
  type DataType,
  type DataTypeSuggestion,
  type Literal,
  type Model,
  type Classifier,
} from '@ramen-suite/core/model';

export type TransferConstraint = Omit<Constraint, 'id' | 'ext'>;
export type TransferLiteral = Omit<Literal, 'id' | 'ext' | 'constraints'> & {
  readonly constraints?: readonly TransferConstraint[];
};
export type TransferDataType = Omit<DataType, 'id' | 'kind' | 'ext' | 'constraints' | 'literals'> & {
  readonly constraints?: readonly TransferConstraint[];
  readonly literals?: readonly TransferLiteral[];
};

/** Copies constraints for a transfer file, without model IDs or extensions. */
export function exportConstraints(constraints: readonly Constraint[] | undefined): readonly TransferConstraint[] | undefined {
  return constraints?.map((constraint: Constraint): TransferConstraint => {
    const { id: _id, ext: _ext, ...fields }: Constraint = constraint;

    return structuredClone(fields);
  });
}

/** Turns transferred constraints back into model constraints with fresh IDs. */
export function restoreConstraints(constraints: readonly TransferConstraint[] | undefined): Constraint[] | undefined {
  return constraints?.map((constraint: TransferConstraint): Constraint => ({
    ...structuredClone(constraint),
    id: ModelFactory.createIdentifier(),
  }));
}

/** Copies a data type for a transfer file, without IDs, kind or extensions. */
export function exportDataType(type: DataType): TransferDataType {
  const { id: _id, kind: _kind, ext: _ext, constraints, literals, ...fields }: DataType = type;

  return {
    ...structuredClone(fields),
    constraints: exportConstraints(constraints),
    literals: literals?.map((literal: Literal): TransferLiteral => {
      const { id: _literalId, ext: _literalExt, constraints: rules, ...values }: Literal = literal;

      return { ...structuredClone(values), constraints: exportConstraints(rules) };
    }),
  };
}

/** Ignores identities, object-key order and empty optional values when reusing an existing definition. */
export function sameDataType(left: TransferDataType, right: TransferDataType): boolean {
  return JSON.stringify(canonicalValue(normaliseType(left))) === JSON.stringify(canonicalValue(normaliseType(right)));
}

function normaliseType(type: TransferDataType): object {
  return {
    ...type,
    description: type.description ?? '',
    constraints: normaliseConstraints(type.constraints),
    literals: type.literals?.map((literal: TransferLiteral): object => ({
      ...literal,
      description: literal.description ?? '',
      constraints: normaliseConstraints(literal.constraints),
    })),
  };
}

function normaliseConstraints(constraints: readonly TransferConstraint[] | undefined): readonly object[] {
  return (constraints ?? []).map((constraint: TransferConstraint): object => ({
    ...constraint,
    description: constraint.description ?? '',
  }));
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item: unknown): unknown => canonicalValue(item));

  if (!value || typeof value !== 'object') return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter((entry: [string, unknown]): boolean => entry[1] !== undefined)
      .sort((left: [string, unknown], right: [string, unknown]): number => left[0].localeCompare(right[0]))
      .map(([key, item]: [string, unknown]): [string, unknown] => [key, canonicalValue(item)]),
  );
}

/** Finds the data type a suggestion points to in the loaded models. */
export function dataTypeDefinition(suggestion: DataTypeSuggestion, models: readonly Model[]): DataType | undefined {
  const model: Model | undefined = models.find((item: Model): boolean => item.id === suggestion.modelId);

  return model?.classifiers.find(
    (item: Classifier): item is DataType => item.kind === 'DataType' && item.id === suggestion.dataTypeId,
  );
}
