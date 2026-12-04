import { ModelFactory, type BuiltinType, type Constraint, type Literal } from '@ramen-suite/core/model';

import { readValueRules, valueRulesError } from './value-rules';

const WHITESPACE: RegExp = /\s+/gu;

export type LiteralIssue = 'nameRequired' | 'nameTaken' | 'valueInvalid' | 'valueTaken' | 'valueRules';

export interface LiteralInput {
  readonly name: string;
  readonly value: string;
}

export function literalValue(name: string, type: BuiltinType): string {
  return type === 'String' ? name.trim().replace(WHITESPACE, '_') : name.trim();
}

export function literalText(literal: Literal, type: BuiltinType): string {
  return String(type === 'String' ? (literal.literal ?? literal.name) : (literal.value ?? literal.literal ?? literal.name));
}

function storedValue(input: LiteralInput, type: BuiltinType): string {
  return input.value.trim() || literalValue(input.name, type);
}

function validNumber(text: string, type: BuiltinType): boolean {
  const value: number = Number(text);

  return text !== '' && Number.isFinite(value) && (type !== 'Integer' || Number.isInteger(value));
}

export function literalIssue(
  input: LiteralInput,
  others: readonly Literal[],
  rules: readonly Constraint[],
  type: BuiltinType,
): LiteralIssue | null {
  const name: string = input.name.trim();
  const value: string = storedValue(input, type);

  if (!name) return 'nameRequired';

  if (others.some((literal: Literal): boolean => literal.name === name)) return 'nameTaken';

  if (type !== 'String' && !validNumber(value, type)) return 'valueInvalid';

  const comparable: string = type === 'String' ? value : String(Number(value));

  if (others.some((literal: Literal): boolean => literalText(literal, type) === comparable)) return 'valueTaken';

  return violatesRules(comparable, rules, type) ? 'valueRules' : null;
}

export function violatesRules(value: string, rules: readonly Constraint[], type: BuiltinType): boolean {
  return valueRulesError({ ...readValueRules(rules), hasChoices: true, choices: value }, type) === 'choices';
}

export function writeLiteral(existing: Literal | undefined, input: LiteralInput, type: BuiltinType): Literal {
  const name: string = input.name.trim();
  const value: string = storedValue(input, type);
  const { literal: _literal, value: _value, ...base }: Literal = existing ?? ModelFactory.createLiteral(name);

  return type === 'String' ? { ...base, name, literal: value } : { ...base, name, value: Number(value) };
}
