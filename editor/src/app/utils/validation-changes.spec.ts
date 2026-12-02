import { type Diagnostic } from '@ramen-suite/core/model';
import { expect, it } from 'vitest';

import { introducedValidationIssues } from './validation-changes';

const relation: Diagnostic = { code: 'RELATION_END_BOUNDS_INVALID', severity: 'error', ref: 'end', message: 'Invalid limits' };
const annotation: Diagnostic = {
  code: 'RAMEN_ANNOTATION_TYPE_DUPLICATE',
  severity: 'error',
  ref: 'shape',
  message: 'Duplicate type',
};

it('allows a repair to reveal annotation findings that Core previously could not check', (): void => {
  expect(introducedValidationIssues([relation], [annotation])).toEqual([]);
});

it('still blocks new annotation errors when annotation validation already ran', (): void => {
  expect(introducedValidationIssues([], [annotation])).toEqual([annotation]);
  const other: Diagnostic = { ...annotation, ref: 'other-shape' };

  expect(introducedValidationIssues([annotation], [annotation, other])).toEqual([other]);
  expect(introducedValidationIssues([{ ...relation, severity: 'warn' }], [annotation])).toEqual([annotation]);
});

it('still blocks new generic errors during a partial repair', (): void => {
  const other: Diagnostic = { ...relation, ref: 'other-end' };

  expect(introducedValidationIssues([relation], [relation, other])).toEqual([other]);
});

it('tracks stable identities across reindexing without confusing relationship ends', (): void => {
  const before: Diagnostic = { ...relation, path: '/models/model/relations/3/from/bounds' };
  const reindexed: Diagnostic = { ...before, path: '/models/model/relations/2/from/bounds' };
  const otherEnd: Diagnostic = { ...before, path: '/models/model/relations/2/to/bounds' };

  expect(introducedValidationIssues([before], [reindexed, otherEnd])).toEqual([otherEnd]);
});
