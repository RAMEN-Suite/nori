import { type FindingTarget, type ValidationFinding } from '../validation-findings';

export interface AnnotationIssues {
  readonly all: readonly string[];
  readonly type: readonly string[];
  readonly properties: readonly string[];
  readonly relations: readonly string[];
  readonly general: readonly string[];
}

/** Core sometimes identifies only the section, so do not blame an arbitrary property or rule. */
export function annotationIssues(findings: readonly ValidationFinding[], modelId: string, shapeId: string): AnnotationIssues {
  const sections: Record<keyof AnnotationIssues, Set<string>> = {
    all: new Set(),
    type: new Set(),
    properties: new Set(),
    relations: new Set(),
    general: new Set(),
  };

  for (const finding of findings) {
    if (
      finding.diagnostic.severity !== 'error' ||
      !finding.targets.some(
        (target: FindingTarget): boolean =>
          target.kind === 'shape' && target.modelId === modelId && target.location.shapeId === shapeId,
      )
    )
      continue;

    const parts: readonly string[] = (finding.diagnostic.path ?? '').split('/');
    const section: keyof AnnotationIssues = parts.includes('properties')
      ? 'properties'
      : parts.includes('relations')
        ? 'relations'
        : finding.guidance === 'annotationType'
          ? 'type'
          : 'general';

    sections.all.add(finding.guidance);
    sections[section].add(finding.guidance);
  }

  return {
    all: [...sections.all],
    type: [...sections.type],
    properties: [...sections.properties],
    relations: [...sections.relations],
    general: [...sections.general],
  };
}
