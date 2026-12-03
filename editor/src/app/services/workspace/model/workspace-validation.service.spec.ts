import { TestBed } from '@angular/core/testing';

import { type Diagnostic } from '@ramen-suite/core/model';
import { beforeEach, expect, it } from 'vitest';

import { createTestWorkspace } from '../../../../testing/workspace';
import { FieldValidationError } from '../../../models/field-validation-error';
import { WorkspaceValidationService } from './workspace-validation.service';

beforeEach((): void => {
  createTestWorkspace();
});

it.each([
  ['ATTRIBUTE_NAME_DUPLICATE', 'name'],
  ['ATTRIBUTE_MULTIPLE_KEYS', 'key'],
  ['ATTRIBUTE_BOUNDS_INVALID', 'maximum'],
  ['RAMEN_ANNOTATION_RELATION_INVALID', 'relations'],
])('maps %s to the corresponding field without exposing the Core diagnostic', (code: string, field: string): void => {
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
  expect(error.message).not.toContain('Internal Core');
  expect(error.message).not.toContain('editor.');
});

it('keeps non-field findings as translated operation errors', (): void => {
  const error: Error = TestBed.inject(WorkspaceValidationService).validationError(
    { code: 'MODEL_IMPORT_MISSING', severity: 'error', message: 'Internal message', path: '/models/test' },
    [],
  );

  expect(error).not.toBeInstanceOf(FieldValidationError);
  expect(error.message).not.toContain('Internal message');
  expect(error.message).not.toContain('validation.');
});
