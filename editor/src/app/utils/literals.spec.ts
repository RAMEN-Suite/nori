import { type Constraint, type Literal } from '@ramen-suite/core/model';
import { expect, it } from 'vitest';

import { literalIssue, literalText, literalValue, writeLiteral } from './literals';

const draft: Literal = { id: 'draft00000000001', name: 'Draft', literal: 'draft' };
const gold: Literal = { id: 'gold000000000001', name: 'Gold', value: 100 };
const short: Constraint = {
  id: 'short00000000001',
  name: 'Rules',
  language: 'json-schema',
  expression: { maxLength: 5 },
};

it('derives the stored value from the name', (): void => {
  expect(literalValue('  final  copy ', 'String')).toBe('final_copy');
  expect(literalValue(' 4.5 ', 'Float')).toBe('4.5');
});

it('reads the stored text of string and number literals', (): void => {
  expect(literalText(draft, 'String')).toBe('draft');
  expect(literalText({ id: 'plain00000000001', name: 'Plain' }, 'String')).toBe('Plain');
  expect(literalText(gold, 'Integer')).toBe('100');
});

it('reports the first problem of a literal', (): void => {
  expect(literalIssue({ name: ' ', value: '' }, [], [], 'String')).toBe('nameRequired');
  expect(literalIssue({ name: 'Draft', value: 'other' }, [draft], [], 'String')).toBe('nameTaken');
  expect(literalIssue({ name: 'New', value: 'draft' }, [draft], [], 'String')).toBe('valueTaken');
  expect(literalIssue({ name: 'Half', value: '0.5' }, [], [], 'Integer')).toBe('valueInvalid');
  expect(literalIssue({ name: 'Hundred', value: '100.0' }, [gold], [], 'Integer')).toBe('valueTaken');
  expect(literalIssue({ name: 'final copy', value: '' }, [], [short], 'String')).toBe('valueRules');
  expect(literalIssue({ name: 'final', value: '' }, [draft], [short], 'String')).toBeNull();
});

it('writes literals and keeps the id and description of an existing one', (): void => {
  expect(writeLiteral({ ...draft, description: 'Kept' }, { name: 'Draft copy', value: '' }, 'String')).toEqual({
    id: draft.id,
    name: 'Draft copy',
    literal: 'Draft_copy',
    description: 'Kept',
  });
  expect(writeLiteral(gold, { name: 'Gold', value: '90' }, 'Integer')).toEqual({ id: gold.id, name: 'Gold', value: 90 });
  expect(writeLiteral(undefined, { name: 'Silver', value: '70' }, 'Float')).toEqual(
    expect.objectContaining({ name: 'Silver', value: 70 }),
  );
});
