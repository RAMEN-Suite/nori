import { expect, it } from 'vitest';
import { dataTypeOptions } from './data-type-options';

it('adds origins only for duplicate names and preserves each distinct reference', (): void => {
  expect(
    dataTypeOptions(
      [
        { name: 'String', ref: 'String', dataTypeId: 'String', baseType: 'String' },
        { name: 'String', ref: 'edition:custom', dataTypeId: 'custom', modelId: 'edition', baseType: 'String' },
        { name: 'Code', ref: 'edition:code', dataTypeId: 'code', modelId: 'edition', baseType: 'String' },
      ],
      () => 'Edition',
      'Built-in types',
    ),
  ).toEqual([
    { label: 'String', value: 'String', origin: 'Built-in types' },
    { label: 'String', value: 'edition:custom', origin: 'Edition' },
    { label: 'Code', value: 'edition:code' },
  ]);
});
