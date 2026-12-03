import { type Diagnostic, type Model } from '@ramen-suite/core/model';
import { RamenModel } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import annotationExample from '../../../../testing/fixtures/validation-annotation-issues.json';
import coreExample from '../../../../testing/fixtures/validation-core-issues.json';
import { readProjectForEditing, type ImportedProject } from './project-import';
import { validationFindings, type ValidationFinding, type ValidationLevel } from './validation-findings';

function findings(input: unknown): readonly ValidationFinding[] {
  const project: ImportedProject = readProjectForEditing(input);
  const model: RamenModel = RamenModel.load(
    project.root,
    project.models.filter((item: Model): boolean => item.id !== project.root.id),
  );
  const levels: readonly ValidationLevel[] = project.models.map((item: Model, index: number): ValidationLevel => ({
    model: item,
    levelIndex: index,
  }));

  return validationFindings(model.validate().diagnostics, levels, 'project');
}

function finding(items: readonly ValidationFinding[], code: string): ValidationFinding {
  const result: ValidationFinding | undefined = items.find((item: ValidationFinding): boolean => item.diagnostic.code === code);

  if (!result) throw new Error(`Missing example finding: ${code}`);

  return result;
}

it('imports the deliberately invalid model and resolves properties, data types and relation ends to editable locations', (): void => {
  const items: readonly ValidationFinding[] = findings(coreExample);
  const duplicate: ValidationFinding = finding(items, 'ATTRIBUTE_NAME_DUPLICATE');
  const type: ValidationFinding = finding(items, 'DATATYPE_NAME_RESERVED');
  const relation: ValidationFinding = finding(items, 'RELATION_END_BOUNDS_INVALID');

  expect(duplicate.targets[0]).toMatchObject({
    name: 'Text.text',
    kind: 'property',
    location: { levelIndex: 1, attributeId: 'DuplicateText0001' },
  });
  expect(type.targets[0]).toMatchObject({ kind: 'datatype', typeRef: 'ReservedString01', location: { levelIndex: 1 } });
  expect(relation.targets[0]?.name).toContain('Letter → Corpus');
  expect(relation.targets[0]?.location.relationId).toBeTruthy();
});

it('resolves RAMEN annotation IDs independently of their position in the file', (): void => {
  const items: readonly ValidationFinding[] = findings(annotationExample);
  const issue: ValidationFinding = finding(items, 'RAMEN_ANNOTATION_BOUNDS_INVALID');

  expect(issue.targets[0]).toMatchObject({ kind: 'shape', name: 'Annotation · sent', location: { levelIndex: 1 } });
  expect(issue.targets[0]?.location.shapeId).toBeTruthy();
  expect(issue.targets[0]?.location.nodeId).toBeTruthy();
  expect(finding(items, 'RAMEN_ANNOTATION_TYPE_DUPLICATE').guidance).toBe('annotationType');
});

it('keeps global findings readable without fabricating a navigation target', (): void => {
  const diagnostic: Diagnostic = { severity: 'warn', code: 'NEW_CORE_CODE', message: 'A new diagnostic without a location.' };
  const items: readonly ValidationFinding[] = validationFindings([diagnostic], [], 'project');

  expect(items[0]).toMatchObject({ diagnostic, guidance: 'other', targets: [] });
});

it('keeps the path owner when different levels reuse local element IDs', (): void => {
  const project: ImportedProject = readProjectForEditing(coreExample);
  const second: Model = { ...structuredClone(project.root), id: 'OtherLevel000001', name: 'Other level' };
  const diagnostic: Diagnostic = {
    severity: 'error',
    code: 'ATTRIBUTE_NAME_DUPLICATE',
    message: 'Duplicate name',
    ref: 'DuplicateText0001',
    path: `/models/${second.id}/classifiers/2/attributes/1/name`,
  };
  const items: readonly ValidationFinding[] = validationFindings(
    [diagnostic],
    [
      { model: project.root, levelIndex: 1 },
      { model: second, levelIndex: 2 },
    ],
    'project',
  );

  expect(items[0]?.targets).toHaveLength(1);
  expect(items[0]?.targets[0]).toMatchObject({ modelName: 'Other level', location: { levelIndex: 2 } });
});

it('keeps reference-only findings on their owning model level without exposing internal IDs', (): void => {
  const project: ImportedProject = readProjectForEditing(coreExample);
  const diagnostic: Diagnostic = {
    severity: 'error',
    code: 'IMPORTED_MODEL_NOT_FOUND',
    message: 'A required import is missing.',
    path: `/models/${project.root.id}/imports/0`,
    ref: 'MissingModel0001',
  };
  const items: readonly ValidationFinding[] = validationFindings(
    [diagnostic],
    [{ model: project.root, levelIndex: 1 }],
    'project',
  );

  expect(items[0]?.targets[0]).toMatchObject({ name: 'Correspondence', kind: 'model', location: { levelIndex: 1 } });
});
