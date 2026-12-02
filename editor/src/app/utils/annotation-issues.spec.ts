import { type Diagnostic } from '@ramen-suite/core/model';
import { expect, it } from 'vitest';

import { annotationIssues } from './annotation-issues';
import { type ValidationFinding } from './validation-findings';

function finding(guidance: string, section: string, modelId: string = 'model'): ValidationFinding {
  const diagnostic: Diagnostic = {
    code: 'RAMEN_ANNOTATION_TYPE_DUPLICATE',
    severity: 'error',
    message: 'Internal Core message',
    path: `/models/${modelId}/annotations/shape/${section}`,
  };

  return {
    id: `${modelId}:${section}`,
    diagnostic,
    guidance,
    targets: [
      {
        kind: 'shape',
        name: 'sent',
        modelName: 'Letters',
        modelId,
        location: { projectId: 'project', levelIndex: 1, shapeId: 'shape' },
      },
    ],
  };
}

it('separates imported name, property and rule errors without marking an unrelated name field', (): void => {
  const findings: readonly ValidationFinding[] = [
    finding('annotationType', 'type'),
    finding('annotationProperty', 'properties'),
    finding('annotationBounds', 'relations'),
    finding('reference', 'annotationId'),
  ];

  expect(annotationIssues(findings, 'model', 'shape')).toEqual({
    all: ['annotationType', 'annotationProperty', 'annotationBounds', 'reference'],
    type: ['annotationType'],
    properties: ['annotationProperty'],
    relations: ['annotationBounds'],
    general: ['reference'],
  });
  expect(annotationIssues(findings.slice(1), 'model', 'shape').type).toEqual([]);
});

it('scopes errors to their level and shape, excludes warnings and clears repaired diagnostics', (): void => {
  const warning: ValidationFinding = finding('annotationType', 'type');
  const findings: readonly ValidationFinding[] = [
    finding('annotationType', 'type', 'other-model'),
    { ...warning, diagnostic: { ...warning.diagnostic, severity: 'warn' } },
  ];

  expect(annotationIssues(findings, 'model', 'shape').all).toEqual([]);
  expect(annotationIssues([warning], 'model', 'other-shape').all).toEqual([]);
  expect(annotationIssues([warning], 'model', 'shape').type).toEqual(['annotationType']);
  expect(annotationIssues([], 'model', 'shape').all).toEqual([]);
});
