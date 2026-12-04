import { DataTypes, type Constraint, type DataType, type DataTypeSuggestion, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { EMPTY_VALUE_RULES, readValueRules, valueRulesError, writeValueRules } from './value-rules';

it('applies a text limit to every list entry and preserves imported rules', (): void => {
  const imported: Constraint = {
    id: 'existingRule0001',
    name: 'Uppercase',
    language: 'regex',
    expression: '^[A-Z]+$',
    severity: 'warn',
    code: 'UPPERCASE',
  };
  const rules: Constraint[] = writeValueRules(
    [imported],
    { ...readValueRules([imported]), hasRange: true, maximum: 3 },
    'String',
    'Value rules',
  );
  const model: RamenModel = RamenModel.create('Value rules');
  const node: Node = model.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;

  model.createAttribute(node, {
    name: 'words',
    typeId: DataTypes.String,
    bounds: { lowerBound: 0, upperBound: -1 },
    constraints: rules,
  });

  expect(model.validateAttributeValue(node, 'words', ['AB', 'CD']).hasErrors).toBe(false);
  expect(model.validateAttributeValue(node, 'words', ['AB', 'LONG']).hasErrors).toBe(true);
  expect(rules[0]).toEqual(imported);

  const updated: Constraint[] = writeValueRules(rules, { ...readValueRules(rules), maximum: 5 }, 'String', 'Value rules');

  expect(updated[1]?.id).toBe(rules[1]?.id);
  expect(updated[0]).toEqual(imported);
});

it('checks integer choices and rejects contradictory or non-finite limits', (): void => {
  expect(valueRulesError({ ...EMPTY_VALUE_RULES, hasRange: true, minimum: 5, maximum: 2 }, 'Integer')).toBe('range');
  expect(valueRulesError({ ...EMPTY_VALUE_RULES, hasRange: true, maximum: Infinity }, 'Float')).toBe('range');
  expect(valueRulesError({ ...EMPTY_VALUE_RULES, hasChoices: true, choices: '1\n2.5' }, 'Integer')).toBe('choices');
  expect(
    valueRulesError(
      { ...EMPTY_VALUE_RULES, hasRange: true, minimum: 1, maximum: 3, hasChoices: true, choices: '2\n4' },
      'Integer',
    ),
  ).toBe('choices');
});

it('enforces allowed values on a reusable type in an importing level', (): void => {
  const base: RamenModel = RamenModel.create('Shared types');
  const rules: Constraint[] = writeValueRules(
    [],
    { ...EMPTY_VALUE_RULES, hasChoices: true, choices: 'draft\nreviewed' },
    'String',
    'Status values',
  );
  const type: DataType = base.createDataType({ name: 'EditorialStatus', baseType: 'String', constraints: rules }).element;
  const edition: RamenModel = base.createNextLevel('Edition');
  const suggestion: DataTypeSuggestion | undefined = edition
    .suggestDataTypes()
    .find((item: DataTypeSuggestion): boolean => item.dataTypeId === type.id);

  expect(suggestion).toBeDefined();
  expect(edition.validateValue(suggestion?.ref ?? '', 'draft').hasErrors).toBe(false);
  expect(edition.validateValue(suggestion?.ref ?? '', 'unknown').hasErrors).toBe(true);
  expect(base.suggestDataTypes().some((item: DataTypeSuggestion): boolean => item.name === 'EditorialStatus')).toBe(true);
});

it('enforces patterns per list entry and preserves their text and rule identity', (): void => {
  const rules: Constraint[] = writeValueRules([], { ...EMPTY_VALUE_RULES, pattern: '^[A-Z]{2}-[0-9]+$' }, 'String', 'Pattern');
  const model: RamenModel = RamenModel.create('Patterns');
  const node: Node = model.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;

  model.createAttribute(node, {
    name: 'signatures',
    typeId: DataTypes.String,
    bounds: { lowerBound: 0, upperBound: -1 },
    constraints: rules,
  });

  expect(model.validateAttributeValue(node, 'signatures', ['AB-12', 'CD-3']).hasErrors).toBe(false);
  expect(model.validateAttributeValue(node, 'signatures', ['AB-12', 'invalid']).hasErrors).toBe(true);

  const updated: Constraint[] = writeValueRules(rules, { ...readValueRules(rules), maximum: 20 }, 'String', 'Pattern');

  expect(updated[0]?.id).toBe(rules[0]?.id);
  expect(readValueRules(updated).pattern).toBe('^[A-Z]{2}-[0-9]+$');
  expect(writeValueRules(rules, { ...readValueRules(rules), pattern: '' }, 'String', 'Pattern')).toEqual([]);

  const spaces: Constraint[] = writeValueRules([], { ...EMPTY_VALUE_RULES, pattern: ' ' }, 'String', 'Space');

  expect(readValueRules(spaces).pattern).toBe(' ');
});

it('rejects malformed patterns, non-text patterns and allowed values that violate the pattern', (): void => {
  expect(valueRulesError({ ...EMPTY_VALUE_RULES, pattern: '[' }, 'String')).toBe('pattern');
  expect(valueRulesError({ ...EMPTY_VALUE_RULES, pattern: '^a$' }, 'Integer')).toBe('pattern');
  expect(valueRulesError({ ...EMPTY_VALUE_RULES, pattern: '^a$', hasChoices: true, choices: 'b' }, 'String')).toBe('choices');
  expect(valueRulesError({ ...EMPTY_VALUE_RULES, pattern: '^a$', hasChoices: true, choices: 'a' }, 'String')).toBeNull();
  expect(valueRulesError({ ...EMPTY_VALUE_RULES, pattern: '^\\p{L}+$' }, 'String')).toBeNull();
});

it('keeps other schema keywords, moves a legacy pattern to regex and writes no ext', (): void => {
  const legacy: Constraint = {
    id: 'guidedRule000001',
    name: 'Value rules',
    language: 'json-schema',
    expression: { format: 'date', maxLength: 5, pattern: '^[0-9-]+$' },
    ext: { noriValueRules: 1 },
  };

  expect(readValueRules([legacy])).toMatchObject({ maximum: 5, pattern: '^[0-9-]+$' });

  const rules: Constraint[] = writeValueRules([legacy], { ...readValueRules([legacy]), maximum: 10 }, 'String', 'Value rules');

  expect(rules[0]).toEqual({
    id: 'guidedRule000001',
    name: 'Value rules',
    language: 'json-schema',
    expression: { format: 'date', maxLength: 10 },
  });
  expect(rules[1]).toMatchObject({ language: 'regex', expression: '^[0-9-]+$' });
  expect(writeValueRules(rules, EMPTY_VALUE_RULES, 'String', 'Value rules')).toEqual([
    { ...rules[0], expression: { format: 'date' } },
  ]);
});
