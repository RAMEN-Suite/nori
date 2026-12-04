import { ModelRef, type DataType, type DataTypeSuggestion } from '@ramen-suite/core/model';
import { RamenModel } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { catalogueDataTypes } from './data-type-catalogue';

it('includes types from every level and keeps their qualified identities', (): void => {
  const base: RamenModel = RamenModel.create('Base');
  const first: DataType = base.createDataType({ name: 'Code', baseType: 'String' }).element;
  const child: RamenModel = base.createNextLevel('Edition');
  const second: DataType = child.createDataType({ name: 'Code', baseType: 'Integer' }).element;
  const types: readonly DataTypeSuggestion[] = catalogueDataTypes(child.getModels());

  expect(
    types.find((type: DataTypeSuggestion): boolean => type.ref === ModelRef.qualify(base.getModel().id, first.id))?.baseType,
  ).toBe('String');
  expect(
    types.find((type: DataTypeSuggestion): boolean => type.ref === ModelRef.qualify(child.getModel().id, second.id))?.baseType,
  ).toBe('Integer');
  expect(types.filter((type: DataTypeSuggestion): boolean => !type.modelId)).toHaveLength(5);
});
