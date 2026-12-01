import { ModelNames, type DataTypeSuggestion } from '@ramen-suite/core/model';

export interface DataTypeOption {
  readonly label: string;
  readonly value: string;
  readonly origin?: string;
}

/** Keep references unchanged; distinguish equal display names with their model of origin. */
export function dataTypeOptions(
  types: readonly DataTypeSuggestion[],
  modelName: (modelId: string) => string,
  builtinLabel: string,
): DataTypeOption[] {
  const counts: Map<string, number> = new Map();

  for (const type of types)
    counts.set(ModelNames.foldClassifierName(type.name), (counts.get(ModelNames.foldClassifierName(type.name)) ?? 0) + 1);

  return types.map((type: DataTypeSuggestion): { origin?: string | undefined; label: string; value: string } => ({
    label: type.name,
    value: type.ref,
    ...((counts.get(ModelNames.foldClassifierName(type.name)) ?? 0) > 1
      ? {
          origin: type.modelId ? modelName(type.modelId) : builtinLabel,
        }
      : {}),
  }));
}
