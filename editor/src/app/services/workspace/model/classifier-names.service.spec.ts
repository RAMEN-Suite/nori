import { TestBed } from '@angular/core/testing';

import { DataTypes, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, type RamenFile } from '@ramen-suite/core/ramen';
import { beforeEach, expect, it } from 'vitest';

import { createTestWorkspace } from '../../../../testing/workspace';
import { FieldValidationError } from '../../../models/field-validation-error';
import { NameConflictError } from '../../../models/name-conflict-error';
import { WorkspaceService } from '../workspace.service';
import { ClassifierNamesService } from './classifier-names.service';

beforeEach((): void => {
  createTestWorkspace();
});

it('permits a node to retain its name and rejects another node using its normalised name', (): void => {
  const workspace: WorkspaceService = TestBed.inject(WorkspaceService);
  const names: ClassifierNamesService = TestBed.inject(ClassifierNamesService);
  const node: Node = workspace.store.getDraft().createNode({ name: 'Résumé', refines: RAMEN_ELEMENT.ENTITY }).element;

  workspace.store.notifyChange();

  expect((): void => names.requireAvailableNodeName('Résumé', node.id)).not.toThrow();
  expect((): void => names.requireAvailableNodeName('Résumé'.normalize('NFD'))).toThrow(NameConflictError);
  expect(names.usedNodeNames(node.id).has('Résumé')).toBe(false);
});

it('identifies a conflicting data type and rejects an invalid draft before any model mutation', (): void => {
  const workspace: WorkspaceService = TestBed.inject(WorkspaceService);
  const names: ClassifierNamesService = TestBed.inject(ClassifierNamesService);

  workspace.store.getDraft().createDataType({ name: 'EditorialStatus', baseType: DataTypes.String });
  workspace.store.notifyChange();
  const before: RamenFile = workspace.store.getDraft().export();
  let conflict: unknown;

  try {
    names.requireAvailableNodeName('EditorialStatus');
  } catch (error: unknown) {
    conflict = error;
  }

  expect(conflict).toBeInstanceOf(NameConflictError);
  expect(conflict instanceof NameConflictError && conflict.conflict).toMatchObject({
    kind: 'DataType',
    name: 'EditorialStatus',
    location: { projectId: 'project', levelIndex: 1 },
  });
  expect((): void => names.requireAvailableNodeName('')).toThrow(FieldValidationError);
  expect(workspace.store.getDraft().export()).toEqual(before);
});
