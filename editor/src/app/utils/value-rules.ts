import { DataTypes, ModelFactory, RegexEvaluator, type BuiltinType, type Constraint } from '@ramen-suite/core/model';

import { OperationError } from '../models/operation-error';

export interface ValueRules {
  readonly hasRange: boolean;
  readonly minimum: number | null;
  readonly maximum: number | null;
  readonly hasChoices: boolean;
  readonly choices: string;
  readonly pattern: string;
}

export const EMPTY_VALUE_RULES: ValueRules = {
  hasRange: false,
  minimum: null,
  maximum: null,
  hasChoices: false,
  choices: '',
  pattern: '',
};

export type ValueRulesError = 'range' | 'choices' | 'pattern';

const regexEvaluator: RegexEvaluator = new RegexEvaluator();

export function builtinType(reference: string): BuiltinType | undefined {
  return Object.values(DataTypes).find((type: BuiltinType): boolean => type === reference);
}

/** Only edits rules created by this form; imported rules retain their identity and metadata. */
export function isValueRule(rule: Constraint): boolean {
  return rule.ext?.['noriValueRules'] === 1;
}

export function readValueRules(rules: readonly Constraint[]): ValueRules {
  const expression: Constraint['expression'] | undefined = rules.find(isValueRule)?.expression;

  if (!expression || typeof expression === 'string') return EMPTY_VALUE_RULES;

  const minimum: unknown = expression['minLength'] ?? expression['minimum'];
  const maximum: unknown = expression['maxLength'] ?? expression['maximum'];
  const choices: unknown = expression['enum'];

  return {
    hasRange: minimum !== undefined || maximum !== undefined,
    minimum: typeof minimum === 'number' ? minimum : null,
    maximum: typeof maximum === 'number' ? maximum : null,
    hasChoices: Array.isArray(choices),
    choices: Array.isArray(choices) ? choices.map(String).join('\n') : '',
    pattern: typeof expression['pattern'] === 'string' ? expression['pattern'] : '',
  };
}

export function choiceValues(values: ValueRules, type: BuiltinType): readonly (string | number)[] {
  const lines: string[] = values.choices
    .split('\n')
    .map((line: string): string => line.trim())
    .filter(Boolean);

  return [...new Set<string | number>(type === 'String' ? lines : lines.map(Number))];
}

function validBound(value: number | null, type: BuiltinType): boolean {
  if (value === null) return true;

  if (!Number.isFinite(value)) return false;

  if (type === 'Float') return true;

  return Number.isInteger(value) && (type !== 'String' || value >= 0);
}

function withinRange(value: string | number, values: ValueRules): boolean {
  const amount: number = typeof value === 'string' ? Array.from(value).length : value;

  return (values.minimum === null || amount >= values.minimum) && (values.maximum === null || amount <= values.maximum);
}

function validChoice(value: string | number, type: BuiltinType): boolean {
  if (typeof value === 'string') return type === 'String';

  return Number.isFinite(value) && (type !== 'Integer' || Number.isInteger(value));
}

function validRange(values: ValueRules, type: BuiltinType): boolean {
  if (!validBound(values.minimum, type) || !validBound(values.maximum, type)) return false;

  return values.minimum === null || values.maximum === null || values.maximum >= values.minimum;
}

function validPattern(values: ValueRules, type: BuiltinType): boolean {
  return !values.pattern || (type === 'String' && regexEvaluator.validateExpression(values.pattern) === undefined);
}

function validChoices(values: ValueRules, type: BuiltinType): boolean {
  const choices: readonly (string | number)[] = choiceValues(values, type);

  if (!['String', 'Integer', 'Float'].includes(type) || !choices.length) return false;

  if (choices.some((value: string | number): boolean => !validChoice(value, type))) return false;

  if (values.hasRange && choices.some((value: string | number): boolean => !withinRange(value, values))) return false;

  const pattern: RegExp | null = values.pattern ? new RegExp(values.pattern, 'u') : null;

  return !pattern || choices.every((value: string | number): boolean => pattern.test(String(value)));
}

export function valueRulesError(values: ValueRules, type: BuiltinType): ValueRulesError | null {
  const supported: boolean = ['String', 'Integer', 'Float'].includes(type);

  if (values.hasRange && (!supported || !validRange(values, type))) return 'range';

  if (!validPattern(values, type)) return 'pattern';

  if (values.hasChoices && !validChoices(values, type)) return 'choices';

  return null;
}

function valueSchema(values: ValueRules, type: BuiltinType): Record<string, unknown> {
  const expression: Record<string, unknown> = {};

  if (values.hasRange) {
    if (values.minimum !== null) expression[type === 'String' ? 'minLength' : 'minimum'] = values.minimum;

    if (values.maximum !== null) expression[type === 'String' ? 'maxLength' : 'maximum'] = values.maximum;
  }

  if (values.hasChoices) expression['enum'] = choiceValues(values, type);

  if (values.pattern && type === 'String') expression['pattern'] = values.pattern;

  return expression;
}

export function writeValueRules(rules: readonly Constraint[], values: ValueRules, type: BuiltinType, name: string): Constraint[] {
  if (valueRulesError(values, type)) throw new OperationError('editor.operationErrors.invalidValueRules');

  const expression: Record<string, unknown> = valueSchema(values, type);
  const existing: Constraint | undefined = rules.find(isValueRule);
  const retained: Constraint[] = rules.filter((rule: Constraint): boolean => !isValueRule(rule));

  if (!Object.keys(expression).length) return retained;

  return [
    ...retained,
    {
      ...existing,
      id: existing?.id ?? ModelFactory.createIdentifier(),
      name: existing?.name ?? name,
      language: 'json-schema',
      expression,
      ext: { ...existing?.ext, noriValueRules: 1 },
    },
  ];
}
