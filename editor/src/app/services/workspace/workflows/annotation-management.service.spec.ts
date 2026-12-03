import { TestBed } from '@angular/core/testing';

import { DataTypes, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, type AnnotationShape } from '@ramen-suite/core/ramen';
import { beforeEach, expect, it, vi } from 'vitest';

import { createTestWorkspace } from '../../../../testing/workspace';
import { type ConfirmationOptions } from '../../../view/components/dialogs/confirmation/confirmation.dialog';
import { DialogService } from '../../interaction/dialog.service';
import { WorkspaceService } from '../workspace.service';
import { AnnotationManagementService } from './annotation-management.service';

let workspace: WorkspaceService;
let owner: Node;
let shape: AnnotationShape;

beforeEach((): void => {
  createTestWorkspace();
  workspace = TestBed.inject(WorkspaceService);
  owner = workspace.store.getDraft().createNode({ name: 'Notes', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  shape = workspace.store.getDraft().createAnnotationShape({
    node: owner,
    type: 'comment',
    properties: [
      { name: 'text', typeId: DataTypes.String },
      { name: 'source', typeId: DataTypes.String },
    ],
    relations: [],
  }).element;
  workspace.store.notifyChange();
  workspace.store.setCurrentNodeId(owner.id);
});

async function accept(options: ConfirmationOptions): Promise<boolean> {
  const action: (() => void | Promise<void>) | undefined = options.buttons
    .flat()
    .find((button: { click?: () => void | Promise<void> }): boolean => !!button.click)?.click;

  if (!action) throw new Error('Expected a destructive action.');

  await action();

  return true;
}

it('keeps all definitions when bulk removal is cancelled', async (): Promise<void> => {
  vi.spyOn(TestBed.inject(DialogService), 'confirmAndWait').mockResolvedValue(false);
  const before: readonly AnnotationShape[] = workspace.store.getDraft().getAnnotationShapes();

  expect(await TestBed.inject(AnnotationManagementService).removeAll(owner.id, 1)).toBe(false);
  expect(workspace.store.getDraft().getAnnotationShapes()).toEqual(before);
});

it('removes only the requested property after confirmation', async (): Promise<void> => {
  vi.spyOn(TestBed.inject(DialogService), 'confirmAndWait').mockImplementation(accept);
  const service: AnnotationManagementService = TestBed.inject(AnnotationManagementService);
  const retained: AnnotationShape['properties'][number] | undefined = shape.properties[1];

  expect(shape.properties).toHaveLength(2);
  expect(
    await service.confirmRemoval('property', { shape, propertyId: shape.properties[0]?.id ?? null, relationIndex: -1 }),
  ).toBe(true);
  expect(workspace.store.getDraft().getAnnotationShapes()[0]?.properties).toEqual([retained]);
});

it('removes every own annotation while preserving annotations of another node', async (): Promise<void> => {
  const draft: ReturnType<typeof workspace.store.getDraft> = workspace.store.getDraft();
  const other: Node = draft.createNode({ name: 'OtherNotes', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const retained: AnnotationShape = draft.createAnnotationShape({ node: other, type: 'retained', relations: [] }).element;

  draft.createAnnotationShape({ node: owner, type: 'review', relations: [] });
  workspace.store.notifyChange();
  vi.spyOn(TestBed.inject(DialogService), 'confirmAndWait').mockImplementation(accept);

  expect(draft.getAnnotationShapes()).toHaveLength(3);
  expect(await TestBed.inject(AnnotationManagementService).removeAll(owner.id, 2)).toBe(true);
  expect(workspace.store.getDraft().getAnnotationShapes()).toEqual([retained]);
});

it('does not apply an old confirmation to a different selected node', async (): Promise<void> => {
  const service: AnnotationManagementService = TestBed.inject(AnnotationManagementService);

  const other: Node = workspace.store.getDraft().createNode({ name: 'OtherNotes', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  workspace.store.notifyChange();
  vi.spyOn(TestBed.inject(DialogService), 'confirmAndWait').mockImplementation(
    async (options: ConfirmationOptions): Promise<boolean> => {
      workspace.store.setCurrentNodeId(other.id);

      return accept(options);
    },
  );
  expect(await service.removeAll(owner.id, 1)).toBe(false);

  expect(workspace.store.getDraft().getAnnotationShapes()).toHaveLength(1);
});

it('duplicates definitions with a free name and new property identities without changing the original', async (): Promise<void> => {
  workspace.store.getDraft().createAnnotationShape({ node: owner, type: 'commentCopy', relations: [] });
  workspace.store.notifyChange();
  const copy: AnnotationShape = await TestBed.inject(AnnotationManagementService).duplicate(
    owner.id,
    shape,
    ['comment', 'commentCopy'],
    40,
  );

  expect(copy.type).toBe('commentCopy2');
  expect(copy.properties[0]?.name).toBe('text');
  expect(copy.properties[0]?.id).not.toBe(shape.properties[0]?.id);
  expect(
    workspace.store
      .getDraft()
      .getAnnotationShapes()
      .find((item: AnnotationShape): boolean => item.id === shape.id),
  ).toEqual(shape);
  expect(workspace.store.getDraft().getAnnotationShapes()).toHaveLength(3);
});
