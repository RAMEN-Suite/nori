import {
  ModelFactory,
  type Attribute,
  type BuiltinType,
  type Classifier,
  type Constraint,
  type DataType,
  type Literal,
  type Relation,
  type RelationEnd,
} from '@ramen-suite/core/model';
import { type AnnotationShape } from '@ramen-suite/core/ramen';

const KEPT_KEYWORDS: ReadonlySet<string> = new Set(['minLength', 'maxLength', 'minimum', 'maximum']);
const IGNORED_KEYWORDS: ReadonlySet<string> = new Set(['type', '$schema']);
const LEGACY_MARKER: string = 'noriValueRules';

export interface DroppedRule {
  readonly owner: string;
  readonly keyword: string;
}

interface NormalisedRules {
  readonly constraints: Constraint[];
  readonly choices: readonly unknown[];
}

function withoutLegacyMarker(rule: Constraint): Constraint {
  if (!rule.ext || !(LEGACY_MARKER in rule.ext)) return rule;

  const { ext, ...plain }: Constraint = rule;
  const { [LEGACY_MARKER]: _marker, ...kept }: Record<string, unknown> = ext;

  return Object.keys(kept).length ? { ...plain, ext: kept } : plain;
}

interface SchemaParts {
  readonly expression: Record<string, unknown>;
  readonly values: unknown[];
  readonly patterns: string[];
  readonly unsupported: string[];
}

function splitSchema(schema: Record<string, unknown>): SchemaParts {
  const parts: SchemaParts = { expression: {}, values: [], patterns: [], unsupported: [] };

  for (const [keyword, value] of Object.entries(schema)) {
    if (KEPT_KEYWORDS.has(keyword) && typeof value === 'number') parts.expression[keyword] = value;
    else if (keyword === 'enum' && Array.isArray(value)) parts.values.push(...value.map((item: unknown): unknown => item));
    else if (keyword === 'const') parts.values.push(value);
    else if (keyword === 'pattern' && typeof value === 'string') parts.patterns.push(value);
    else if (!IGNORED_KEYWORDS.has(keyword)) parts.unsupported.push(keyword);
  }

  return parts;
}

function normaliseRules(
  rules: readonly Constraint[] | undefined,
  owner: string,
  dropped: DroppedRule[],
  literalChoices: boolean,
): NormalisedRules {
  const constraints: Constraint[] = [];
  const choices: unknown[] = [];

  for (const source of rules ?? []) {
    if (source.language !== 'json-schema' || typeof source.expression === 'string') {
      constraints.push(source);
      continue;
    }

    const rule: Constraint = withoutLegacyMarker(source);
    const { expression, values, patterns, unsupported }: SchemaParts = splitSchema(source.expression);

    dropped.push(...unsupported.map((keyword: string): DroppedRule => ({ owner, keyword })));
    constraints.push(
      ...patterns.map((pattern: string): Constraint => ({
        ...rule,
        id: ModelFactory.createIdentifier(),
        language: 'regex',
        expression: pattern,
      })),
    );

    if (literalChoices) choices.push(...values);
    else if (values.length) expression['enum'] = [...new Set(values)];

    if (Object.keys(expression).length) constraints.push({ ...rule, expression });
  }

  return { constraints, choices };
}

function choiceLiterals(choices: readonly unknown[], type: BuiltinType): Literal[] {
  const values: (string | number)[] = choices.flatMap((choice: unknown): (string | number)[] => {
    if (type === 'String') return typeof choice === 'string' || typeof choice === 'number' ? [String(choice)] : [];

    return typeof choice === 'number' && Number.isFinite(choice) && (type !== 'Integer' || Number.isInteger(choice))
      ? [choice]
      : [];
  });

  return [...new Set(values)].map((value: string | number): Literal =>
    typeof value === 'string'
      ? ModelFactory.createLiteral(value, value)
      : ModelFactory.createLiteral(String(value), undefined, value),
  );
}

function normaliseLiteral(literal: Literal, owner: string, dropped: DroppedRule[]): Literal {
  return literal.constraints
    ? { ...literal, constraints: normaliseRules(literal.constraints, `${owner}.${literal.name}`, dropped, false).constraints }
    : literal;
}

function normaliseDataType(type: DataType, dropped: DroppedRule[]): DataType {
  const rules: NormalisedRules = normaliseRules(type.constraints, type.name, dropped, true);

  if (type.literals?.length && rules.choices.length) dropped.push({ owner: type.name, keyword: 'enum' });

  const [first, ...rest]: Literal[] =
    type.literals?.map((literal: Literal): Literal => normaliseLiteral(literal, type.name, dropped)) ??
    choiceLiterals(rules.choices, type.baseType);

  return {
    ...type,
    ...(type.constraints && { constraints: rules.constraints }),
    ...(first && { literals: [first, ...rest] }),
  };
}

function normaliseAttribute(attribute: Attribute, owner: string, dropped: DroppedRule[]): Attribute {
  return attribute.constraints
    ? {
        ...attribute,
        constraints: normaliseRules(attribute.constraints, `${owner}.${attribute.name}`, dropped, false).constraints,
      }
    : attribute;
}

function normaliseEnd(end: RelationEnd, owner: string, dropped: DroppedRule[]): RelationEnd {
  return end.constraints ? { ...end, constraints: normaliseRules(end.constraints, owner, dropped, false).constraints } : end;
}

/** Keeps the rules NORI can edit: limits, allowed values and patterns; data types get their allowed values as literals. */
export function normaliseClassifier(classifier: Classifier, dropped: DroppedRule[]): Classifier {
  if (classifier.kind === 'DataType') return normaliseDataType(classifier, dropped);

  return {
    ...classifier,
    ...(classifier.constraints && {
      constraints: normaliseRules(classifier.constraints, classifier.name, dropped, false).constraints,
    }),
    attributes: classifier.attributes.map((attribute: Attribute): Attribute =>
      normaliseAttribute(attribute, classifier.name, dropped),
    ),
  };
}

export function normaliseRelation(relation: Relation, dropped: DroppedRule[]): Relation {
  return {
    ...relation,
    ...(relation.constraints && {
      constraints: normaliseRules(relation.constraints, relation.name, dropped, false).constraints,
    }),
    from: normaliseEnd(relation.from, relation.name, dropped),
    to: normaliseEnd(relation.to, relation.name, dropped),
  };
}

export function normaliseShape(shape: AnnotationShape, dropped: DroppedRule[]): AnnotationShape {
  return {
    ...shape,
    properties: shape.properties.map((property: Attribute): Attribute => normaliseAttribute(property, shape.type, dropped)),
  };
}
