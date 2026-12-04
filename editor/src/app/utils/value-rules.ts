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

const GUIDED_KEYWORDS: ReadonlySet<string> = new Set(['minLength', 'maxLength', 'minimum', 'maximum', 'enum', 'pattern']);

const LEGACY_MARKER: string = 'noriValueRules';

type Schema = Record<string, unknown>;

function schemaRule(rules: readonly Constraint[]): (Constraint & { expression: Schema }) | undefined {
  return rules.find(
    (rule: Constraint): rule is Constraint & { expression: Schema } =>
      rule.language === 'json-schema' && typeof rule.expression !== 'string' && !Array.isArray(rule.expression),
  );
}

function patternRule(rules: readonly Constraint[]): (Constraint & { expression: string }) | undefined {
  return rules.find(
    (rule: Constraint): rule is Constraint & { expression: string } =>
      rule.language === 'regex' && typeof rule.expression === 'string',
  );
}

export function hasValueRules(rules: readonly Constraint[]): boolean {
  return rules.some((rule: Constraint): boolean => rule.language === 'json-schema' || rule.language === 'regex');
}

export function readValueRules(rules: readonly Constraint[]): ValueRules {
  const schema: Schema = schemaRule(rules)?.expression ?? {};
  const minimum: unknown = schema['minLength'] ?? schema['minimum'];
  const maximum: unknown = schema['maxLength'] ?? schema['maximum'];
  const choices: unknown = schema['enum'];
  const pattern: unknown = patternRule(rules)?.expression ?? schema['pattern'];

  return {
    hasRange: minimum !== undefined || maximum !== undefined,
    minimum: typeof minimum === 'number' ? minimum : null,
    maximum: typeof maximum === 'number' ? maximum : null,
    hasChoices: Array.isArray(choices),
    choices: Array.isArray(choices) ? choices.map(String).join('\n') : '',
    pattern: typeof pattern === 'string' ? pattern : '',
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

function guidedSchema(values: ValueRules, type: BuiltinType): Schema {
  const expression: Schema = {};

  if (values.hasRange) {
    if (values.minimum !== null) expression[type === 'String' ? 'minLength' : 'minimum'] = values.minimum;

    if (values.maximum !== null) expression[type === 'String' ? 'maxLength' : 'maximum'] = values.maximum;
  }

  if (values.hasChoices) expression['enum'] = choiceValues(values, type);

  return expression;
}

function mergeSchema(current: Schema, guided: Schema): Schema {
  const merged: Schema = {};

  for (const [keyword, value] of Object.entries(current)) {
    if (!GUIDED_KEYWORDS.has(keyword)) merged[keyword] = value;
    else if (keyword in guided) merged[keyword] = guided[keyword];
  }

  return { ...merged, ...guided };
}

function withoutLegacyMarker(rule: Constraint): Constraint {
  if (!rule.ext || !(LEGACY_MARKER in rule.ext)) return rule;

  const { ext, ...plain }: Constraint = rule;
  const { [LEGACY_MARKER]: _marker, ...kept }: Record<string, unknown> = ext;

  return Object.keys(kept).length ? { ...plain, ext: kept } : plain;
}

/** Edits the first JSON Schema and regex rule in place, so every other keyword and rule stays as it is. */
export function writeValueRules(rules: readonly Constraint[], values: ValueRules, type: BuiltinType, name: string): Constraint[] {
  if (valueRulesError(values, type)) throw new OperationError('editor.operationErrors.invalidValueRules');

  const schema: (Constraint & { expression: Schema }) | undefined = schemaRule(rules);
  const pattern: Constraint | undefined = patternRule(rules);
  const expression: Schema = mergeSchema(schema?.expression ?? {}, guidedSchema(values, type));
  const text: string = type === 'String' ? values.pattern : '';
  const next: Constraint[] = rules.flatMap((rule: Constraint): Constraint[] => {
    if (rule === schema) return Object.keys(expression).length ? [{ ...withoutLegacyMarker(rule), expression }] : [];

    if (rule === pattern) return text ? [{ ...rule, expression: text }] : [];

    return [rule];
  });

  if (!schema && Object.keys(expression).length)
    next.push({ id: ModelFactory.createIdentifier(), name, language: 'json-schema', expression });

  if (!pattern && text) next.push({ id: ModelFactory.createIdentifier(), name, language: 'regex', expression: text });

  return next;
}
