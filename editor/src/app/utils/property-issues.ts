import { type Attribute, type Diagnostic, type Model } from '@ramen-suite/core/model';

export interface PropertyIssue {
  readonly field: string;
  readonly message: string;
}

const PROPERTY_DIAGNOSTIC_PATH_PATTERN: RegExp = /^\/models\/([^/]+)\/classifiers\/(\d+)\/attributes(?:\/(\d+))?(?:\/([^/]+))?/;

/** Groups imported diagnostics by model and property, preserving the field that needs repair. */
export function propertyIssues(
  findings: readonly Diagnostic[],
  models: readonly Model[],
  describe: (code: string) => string,
): ReadonlyMap<string, readonly PropertyIssue[]> {
  const issues: Map<string, PropertyIssue[]> = new Map();

  for (const finding of findings) {
    if (finding.severity !== 'error') continue;

    const target: readonly [string, PropertyIssue] | undefined = propertyIssue(finding, models, describe);

    if (!target) continue;

    const [key, issue]: readonly [string, PropertyIssue] = target;
    const group: PropertyIssue[] = issues.get(key) ?? [];

    group.push(issue);
    issues.set(key, group);
  }

  return issues;
}

function propertyIssue(
  finding: Diagnostic,
  models: readonly Model[],
  describe: (code: string) => string,
): readonly [string, PropertyIssue] | undefined {
  const match: RegExpMatchArray | null | undefined = finding.path?.match(PROPERTY_DIAGNOSTIC_PATH_PATTERN);

  if (!match) return undefined;

  const [, modelId, classifierIndex, attributeIndex, pathField]: RegExpMatchArray = match;
  const classifier: Model['classifiers'][number] | undefined = models.find((model: Model): boolean => model.id === modelId)
    ?.classifiers[Number(classifierIndex)];

  if (classifier?.kind !== 'Node') return undefined;

  const attribute: Attribute | undefined =
    attributeIndex === undefined
      ? classifier.attributes.find((item: Attribute): boolean => item.id === finding.ref)
      : classifier.attributes[Number(attributeIndex)];

  if (!attribute) return undefined;

  const field: string = pathField ?? (finding.code.includes('ATTRIBUTE_NAME') ? 'name' : '');

  return [JSON.stringify([modelId, attribute.id]), { field, message: describe(finding.code) }];
}
