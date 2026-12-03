import { TestBed } from '@angular/core/testing';

import { DiagnosticPath, type Diagnostic } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, type AnnotationShape } from '@ramen-suite/core/ramen';
import { beforeEach, expect, it } from 'vitest';

import { createTestWorkspace } from '../../../../testing/workspace';
import { FieldValidationError } from '../../../models/field-validation-error';
import { WorkspaceService } from '../workspace.service';
import { WorkspaceValidationService } from './workspace-validation.service';

beforeEach((): void => {
  createTestWorkspace();
});

it.each([
  [
    'ATTRIBUTE_NAME_DUPLICATE',
    'name',
    'This name is already used on this node, including inherited properties. Choose another name.',
  ],
  ['ATTRIBUTE_MULTIPLE_KEYS', 'key', 'A node can only have one ID property, including inherited ones.'],
  [
    'ATTRIBUTE_BOUNDS_INVALID',
    'maximum',
    'The minimum count must be at least 0. The maximum must be at least the minimum; leave it empty for unlimited values.',
  ],
  [
    'RAMEN_ANNOTATION_RELATION_INVALID',
    'relations',
    'This change would make the model invalid: The selected relationship cannot be used by this annotation rule.',
  ],
])(
  'maps %s to the corresponding field without exposing the Core diagnostic',
  (code: string, field: string, message: string): void => {
    const validation: WorkspaceValidationService = TestBed.inject(WorkspaceValidationService);
    const issue: Diagnostic = {
      code,
      severity: 'error',
      message: 'Internal Core message with an identifier',
      path: '/models/test',
    };
    const error: Error = validation.validationError(issue, []);

    expect(error).toBeInstanceOf(FieldValidationError);
    expect(error instanceof FieldValidationError && error.field).toBe(field);
    expect(error.message).toBe(message);
  },
);

it('keeps non-field findings as translated operation errors', (): void => {
  const error: Error = TestBed.inject(WorkspaceValidationService).validationError(
    { code: 'IMPORTED_MODEL_NOT_FOUND', severity: 'error', message: 'Internal message', path: '/models/test' },
    [],
  );

  expect(error).not.toBeInstanceOf(FieldValidationError);
  expect(error.message).toBe(
    'This change would make the model invalid: An import is missing, repeated, circular or does not match.',
  );
});

it('names the owning annotation when bounds conflict at its relationship path', (): void => {
  const workspace: WorkspaceService = TestBed.inject(WorkspaceService);
  const draft: ReturnType<typeof workspace.store.getDraft> = workspace.store.getDraft();
  const shape: AnnotationShape = draft.createAnnotationShape({
    node: draft.createNode({ name: 'Notes', refines: RAMEN_ELEMENT.ANNOTATION }).element,
    type: 'sent',
    relations: [],
  }).element;
  const issue: Diagnostic = {
    code: 'RAMEN_ANNOTATION_BOUNDS_INVALID',
    severity: 'error',
    ref: shape.id,
    path: DiagnosticPath.root()
      .property('models')
      .property(draft.getModel().id)
      .property('annotations')
      .property(shape.id)
      .property('relations')
      .toString(),
    message: 'Internal bounds error',
  };

  const error: Error = TestBed.inject(WorkspaceValidationService).validationError(issue, draft.getModels());

  expect(error).toBeInstanceOf(FieldValidationError);
  expect(error instanceof FieldValidationError && error.field).toBe('maximum');
  expect(error.message).toBe(
    'Change not saved. A rule for the annotation sent allows a number of links outside the relationship limits. Adjust the rule or the relationship limits.',
  );
});
