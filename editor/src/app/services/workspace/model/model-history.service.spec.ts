import { TestBed } from '@angular/core/testing';

import { type Model, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { createTestWorkspace, type TestWorkspace } from '../../../../testing/workspace';
import { ModelHistoryService, type HistorySnapshot } from './model-history.service';

function rename(workspace: TestWorkspace, node: Node, name: string): void {
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);
  const before: HistorySnapshot = history.capture();

  workspace.store.getDraft().updateNode(node.id, { name });
  workspace.store.notifyChange();
  history.record(before);
}

it('keeps redo after a no-op and discards it when a new edit starts a different history branch', async (): Promise<void> => {
  const workspace: TestWorkspace = createTestWorkspace();
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);
  const node: Node = workspace.store.getDraft().createNode({ name: 'Letter', refines: RAMEN_ELEMENT.CONTENT }).element;

  workspace.store.notifyChange();
  rename(workspace, node, 'Witness');
  await history.undo((): Promise<void> => Promise.resolve());

  expect(workspace.store.getDraft().getNode(node.id)?.name).toBe('Letter');
  expect(history.canRedo()).toBe(true);
  history.record(history.capture());

  expect(history.canRedo()).toBe(true);
  rename(workspace, node, 'Document');

  expect(history.canRedo()).toBe(false);
  expect(history.canUndo()).toBe(true);
});

it('restores the current model after a failed undo and keeps the undo step available', async (): Promise<void> => {
  const workspace: TestWorkspace = createTestWorkspace();
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);
  const node: Node = workspace.store.getDraft().createNode({ name: 'Letter', refines: RAMEN_ELEMENT.CONTENT }).element;

  workspace.store.notifyChange();
  rename(workspace, node, 'Witness');
  const before: readonly Model[] = workspace.store.getModels();

  await expect(history.undo((): Promise<void> => Promise.reject(new Error('Cannot save')))).rejects.toThrow('Cannot save');

  expect(workspace.store.getModels()).toEqual(before);
  expect(history.canUndo()).toBe(true);
  expect(history.canRedo()).toBe(false);
  await history.undo((): Promise<void> => Promise.resolve());

  expect(workspace.store.getDraft().getNode(node.id)?.name).toBe('Letter');
});

it('invalidates captured edits and redo when the selected project session changes', async (): Promise<void> => {
  const workspace: TestWorkspace = createTestWorkspace();
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);
  const node: Node = workspace.store.getDraft().createNode({ name: 'Letter', refines: RAMEN_ELEMENT.CONTENT }).element;

  workspace.store.notifyChange();
  rename(workspace, node, 'Witness');
  await history.undo((): Promise<void> => Promise.resolve());
  const stale: HistorySnapshot = history.capture();

  expect(history.canRedo()).toBe(true);
  workspace.selectionChanges.next('other-project');
  rename(workspace, node, 'New session');
  history.rollback(stale);

  expect(workspace.store.getDraft().getNode(node.id)?.name).toBe('New session');
  expect(history.canRedo()).toBe(false);
});

it('offers node-local undo only for a change to that node and section', (): void => {
  const workspace: TestWorkspace = createTestWorkspace();
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);
  const first: Node = workspace.store.getDraft().createNode({ name: 'Letter', refines: RAMEN_ELEMENT.CONTENT }).element;
  const second: Node = workspace.store.getDraft().createNode({ name: 'Note', refines: RAMEN_ELEMENT.CONTENT }).element;

  workspace.store.notifyChange();
  workspace.store.setCurrentNodeId(first.id);
  rename(workspace, first, 'Witness');

  expect(history.canRestoreCurrentNode('undo')).toBe(true);
  expect(history.canRestoreCurrentNode('undo', 'properties')).toBe(false);
  workspace.store.setCurrentNodeId(second.id);

  expect(history.canRestoreCurrentNode('undo')).toBe(false);
  expect(history.canUndo()).toBe(true);
});
