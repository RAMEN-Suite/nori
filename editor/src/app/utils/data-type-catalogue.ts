import {
  DataTypes,
  ModelRef,
  type BuiltinType,
  type Classifier,
  type DataTypeSuggestion,
  type Model,
} from '@ramen-suite/core/model';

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
