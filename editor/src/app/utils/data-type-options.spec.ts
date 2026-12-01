import { expect, it } from 'vitest';

import { dataTypeOptions, type DataTypeOption } from './data-type-options';

it('adds origins only for duplicate names and preserves each distinct reference', (): void => {
  expect(
    dataTypeOptions(
      [
        { name: 'String', ref: 'String', dataTypeId: 'String', baseType: 'String' },
        { name: 'String', ref: 'edition:custom', dataTypeId: 'custom', modelId: 'edition', baseType: 'String' },
        { name: 'Code', ref: 'edition:code', dataTypeId: 'code', modelId: 'edition', baseType: 'String' },
      ],
      (): string => 'Edition',
      'Built-in types',
    ),
  ).toEqual([
    { label: 'String', value: 'String', origin: 'Built-in types' },
    { label: 'String', value: 'edition:custom', origin: 'Edition' },
    { label: 'Code', value: 'edition:code' },
  ]);
});

it('uses Core Unicode comparison keys to distinguish visually equal names from different levels', (): void => {
  const options: readonly DataTypeOption[] = dataTypeOptions(
    [
      { name: 'Café', ref: 'first:code', dataTypeId: 'code', modelId: 'first', baseType: 'String' },
      { name: 'Cafe\u0301', ref: 'second:code', dataTypeId: 'code', modelId: 'second', baseType: 'String' },
    ],
    (id: string): string => id,
    'Built-in types',
  );

  expect(options.map((option: DataTypeOption): string | undefined => option.origin)).toEqual(['first', 'second']);
  expect(options.map((option: DataTypeOption): string => option.value)).toEqual(['first:code', 'second:code']);
});
