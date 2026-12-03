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
    properties: [{ name: 'text', typeId: DataTypes.String }],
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

it('keeps definitions on cancellation and removes only the requested property after confirmation', async (): Promise<void> => {
  const service: AnnotationManagementService = TestBed.inject(AnnotationManagementService);
  const dialogs: DialogService = TestBed.inject(DialogService);
  const confirm: ReturnType<typeof vi.fn<(options: ConfirmationOptions) => Promise<boolean>>> = vi
    .fn<(options: ConfirmationOptions) => Promise<boolean>>()
    .mockResolvedValueOnce(false)
    .mockImplementationOnce(accept);

  vi.spyOn(dialogs, 'confirmAndWait').mockImplementation(confirm);

  expect(await service.removeAll(owner.id, 1)).toBe(false);
  expect(workspace.store.getDraft().getAnnotationShapes()).toHaveLength(1);
  expect(
    await service.confirmRemoval('property', { shape, propertyId: shape.properties[0]?.id ?? null, relationIndex: -1 }),
  ).toBe(true);
  expect(workspace.store.getDraft().getAnnotationShapes()[0]?.properties).toEqual([]);
});

it('does not apply an old confirmation to a different selected node', async (): Promise<void> => {
  const service: AnnotationManagementService = TestBed.inject(AnnotationManagementService);

  vi.spyOn(TestBed.inject(DialogService), 'confirmAndWait').mockImplementation(
    async (options: ConfirmationOptions): Promise<boolean> => {
      workspace.store.setCurrentNodeId(null);

      return accept(options);
    },
  );
  expect(await service.removeAll(owner.id, 1)).toBe(false);

  expect(workspace.store.getDraft().getAnnotationShapes()).toHaveLength(1);
});

it('duplicates definitions with a free name and new property identities without changing the original', async (): Promise<void> => {
  const copy: AnnotationShape = await TestBed.inject(AnnotationManagementService).duplicate(owner.id, shape, ['comment'], 40);

  expect(copy.type).not.toBe(shape.type);
  expect(copy.properties[0]?.name).toBe('text');
  expect(copy.properties[0]?.id).not.toBe(shape.properties[0]?.id);
  expect(shape.type).toBe('comment');
  expect(workspace.store.getDraft().getAnnotationShapes()).toHaveLength(2);
});
