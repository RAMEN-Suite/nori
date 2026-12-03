import { TestBed } from '@angular/core/testing';

import { DataTypes, type Attribute, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, type AnnotationShape, type RamenFile } from '@ramen-suite/core/ramen';
import { beforeEach, expect, it, vi, type MockInstance } from 'vitest';

import { createTestWorkspace } from '../../../../testing/workspace';
import { type ConfirmationOptions } from '../../../view/components/dialogs/confirmation/confirmation.dialog';
import { DialogService } from '../../interaction/dialog.service';
import { WorkspaceService } from '../workspace.service';
import { AnnotationPropertySharingService } from './annotation-property-sharing.service';

let workspace: WorkspaceService;
let owner: Node;

beforeEach((): void => {
  createTestWorkspace();
  workspace = TestBed.inject(WorkspaceService);
  const draft: ReturnType<typeof workspace.store.getDraft> = workspace.store.getDraft();

  owner = draft.createNode({ name: 'Notes', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  draft.createAnnotationShape({
    node: owner,
    type: 'comment',
    properties: [{ name: 'source', typeId: DataTypes.String }],
    relations: [],
  });
  workspace.store.notifyChange();
  workspace.store.setCurrentNodeId(owner.id);
});

it('creates an independent property without asking to replace annotation definitions', async (): Promise<void> => {
  const service: AnnotationPropertySharingService = TestBed.inject(AnnotationPropertySharingService);
  const dialogs: DialogService = TestBed.inject(DialogService);

  expect(service.needsConfirmation(owner.id, [{ name: 'memo', typeId: DataTypes.String }])).toBe(false);
  const result: readonly Attribute[] | null = await service.create(owner.id, [{ name: 'memo', typeId: DataTypes.String }]);

  expect(result).toHaveLength(1);
  expect(workspace.store.getDraft().getNode(owner.id)?.attributes).toEqual(result);
  expect(workspace.store.getDraft().getAnnotationShapes()[0]?.properties[0]?.name).toBe('source');
  expect(dialogs.current()).toBeNull();
});

it('previews the affected annotation and keeps the model unchanged when sharing is cancelled', async (): Promise<void> => {
  const service: AnnotationPropertySharingService = TestBed.inject(AnnotationPropertySharingService);
  const dialogs: DialogService = TestBed.inject(DialogService);
  const confirm: MockInstance<DialogService['confirm']> = vi.spyOn(dialogs, 'confirm');
  const before: RamenFile = workspace.store.getDraft().export();

  expect(service.needsConfirmation(owner.id, [{ name: 'source', typeId: DataTypes.Integer }])).toBe(true);
  const operation: Promise<readonly Attribute[] | null> = service.create(owner.id, [
    { name: 'source', typeId: DataTypes.Integer },
  ]);

  TestBed.tick();
  expect(confirm.mock.calls[0]?.[0].affectedProperties).toEqual([
    expect.objectContaining({ name: 'Notes', shapeType: 'comment', property: 'source', previousType: 'String' }),
  ]);
  dialogs.close();
  TestBed.tick();

  await expect(operation).resolves.toBeNull();
  expect(workspace.store.getDraft().export()).toEqual(before);
});

it('promotes the confirmed property to the node and removes its conflicting annotation definition', async (): Promise<void> => {
  const dialogs: DialogService = TestBed.inject(DialogService);
  const confirm: MockInstance<DialogService['confirm']> = vi.spyOn(dialogs, 'confirm');
  const operation: Promise<readonly Attribute[] | null> = TestBed.inject(AnnotationPropertySharingService).create(owner.id, [
    { name: 'source', typeId: DataTypes.Integer },
  ]);
  const options: ConfirmationOptions | undefined = confirm.mock.calls[0]?.[0];
  const apply: (() => void | Promise<void>) | undefined = options?.buttons
    .flat()
    .find((button: { click?: () => void | Promise<void> }): boolean => !!button.click)?.click;

  if (!apply) throw new Error('Missing sharing confirmation action.');

  await apply();
  const result: readonly Attribute[] | null = await operation;
  const shape: AnnotationShape | undefined = workspace.store.getDraft().getAnnotationShapes()[0];

  expect(result).toHaveLength(1);
  expect(result?.[0]?.typeId).toBe(DataTypes.Integer);
  expect(workspace.store.getDraft().getNode(owner.id)?.attributes).toEqual(result);
  expect(shape?.properties).toEqual([]);
  expect(workspace.store.getDraft().validate().valid).toBe(true);
});
