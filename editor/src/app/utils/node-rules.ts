import { ModelFactory, ModelRef, type AttributeInfo, type Constraint } from '@ramen-suite/core/model';

export interface PropertyDependency {
  readonly from: string;
  readonly to: string;
}

export function propertyReference(property: AttributeInfo): string {
  return ModelRef.qualify(property.declaredBy.modelId, property.attributeId);
}

export function propertyDependency(rule: Constraint): PropertyDependency | null {
  const metadata: unknown = rule.ext?.['noriDependency'];
  return metadata &&
    typeof metadata === 'object' &&
    'from' in metadata &&
    'to' in metadata &&
    typeof metadata.from === 'string' &&
    typeof metadata.to === 'string'
    ? { from: metadata.from, to: metadata.to }
    : null;
}

/** Store stable property references as editor metadata; Core evaluates the standard schema. */
export function dependencyRule(from: AttributeInfo, to: AttributeInfo, name: string, current?: Constraint): Constraint {
  return {
    ...current,
    id: current?.id ?? ModelFactory.createIdentifier(),
    name,
    language: 'json-schema',
    expression: { dependentRequired: { [from.name]: [to.name] } },
    ext: { ...current?.ext, noriDependency: { from: propertyReference(from), to: propertyReference(to) } },
  };
}
