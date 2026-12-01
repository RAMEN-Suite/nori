import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { beforeEach, expect, it, vi } from 'vitest';

import { ActionFeedbackService } from '../../interaction/action-feedback.service';
import { type WorkspaceLocation } from '../../../models/workspace-location';
import { DialogService } from '../../interaction/dialog.service';
import { NavigationService } from '../../interaction/navigation.service';
import { ProjectService } from '../../projects/project.service';
import { GraphToolsService } from '../editing/graph-tools.service';
import { PropertyEditingService } from '../editing/property-editing.service';
import { RemovalReviewService } from './removal-review.service';

class PreviewDialog {}
const navigate: ReturnType<typeof vi.fn<(location: WorkspaceLocation) => Promise<boolean>>> =
  vi.fn<(location: WorkspaceLocation) => Promise<boolean>>();
const open: ReturnType<typeof vi.fn<(attributeId: string, section: string) => void>> =
  vi.fn<(attributeId: string, section: string) => void>();
const current: WritableSignal<ReturnType<PropertyEditingService['current']>> = signal(null);
const inspect: ReturnType<typeof vi.fn<PropertyEditingService['inspect']>> = vi.fn<PropertyEditingService['inspect']>();
const setSection: ReturnType<typeof vi.fn<PropertyEditingService['setSection']>> = vi.fn<PropertyEditingService['setSection']>();
const propertyFocus: WritableSignal<string | null> = signal(null);
const closeEditor: ReturnType<typeof vi.fn<() => void>> = vi.fn<() => void>();
const exitTool: ReturnType<typeof vi.fn<() => void>> = vi.fn<() => void>();
const reportError: ReturnType<typeof vi.fn<(error: unknown) => void>> = vi.fn<(error: unknown) => void>();
const shapeFocus: WritableSignal<{ shapeId: string; attributeId: string } | null> = signal<{
  shapeId: string;
  attributeId: string;
} | null>(null);

beforeEach((): void => {
  vi.resetAllMocks();
  navigate.mockResolvedValue(true);
  inspect.mockResolvedValue(true);
  current.set(null);
  closeEditor.mockImplementation((): void => current.set(null));
  propertyFocus.set(null);
  shapeFocus.set(null);
  TestBed.configureTestingModule({
    providers: [
      { provide: TranslocoService, useValue: { translate: (key: string): string => key } },
      { provide: NavigationService, useValue: { navigateToLocation: navigate } },
      { provide: ProjectService, useValue: { reportError } },
      {
        provide: PropertyEditingService,
        useValue: {
          open,
          current,
          inspect,
          setSection,
          propertyFocus,
          closeOnNavigation: closeEditor,
          shapePropertyFocus: shapeFocus,
        },
      },
      { provide: GraphToolsService, useValue: { exit: exitTool } },
    ],
  });
  TestBed.inject(DialogService).open(PreviewDialog, { header: 'Remove node', detailsOpen: true });
});

it('closes the entire removal preview and makes a normal jump without a retained return action', async (): Promise<void> => {
  const dialogs: DialogService = TestBed.inject(DialogService);

  navigate.mockImplementation((): Promise<boolean> => {
    expect(dialogs.current()).toBeNull();

    return Promise.resolve(true);
  });
  const location: WorkspaceLocation = { projectId: 'project', levelIndex: 1, nodeId: 'node' };

  await TestBed.inject(RemovalReviewService).inspect(location);

  expect(navigate).toHaveBeenCalledExactlyOnceWith(location);
  expect(closeEditor).toHaveBeenCalledOnce();
  expect(exitTool).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
  expect(dialogs.current()).toBeNull();
});

it('opens and selects a property or annotation-shape property after the jump', async (): Promise<void> => {
  const review: RemovalReviewService = TestBed.inject(RemovalReviewService);
  const location: WorkspaceLocation = { projectId: 'project', levelIndex: 1, nodeId: 'node', attributeId: 'property' };

  await review.inspect(location);

  expect(open).toHaveBeenCalledExactlyOnceWith('property', 'properties');

  TestBed.inject(DialogService).open(PreviewDialog);
  await review.inspect({ ...location, shapeId: 'shape' });

  expect(shapeFocus()).toEqual({ shapeId: 'shape', attributeId: 'property' });
  expect(open).toHaveBeenLastCalledWith('property', 'shapes');
});

it('does not restore the preview if navigation fails and ignores inspection during deletion', async (): Promise<void> => {
  const dialogs: DialogService = TestBed.inject(DialogService);
  const review: RemovalReviewService = TestBed.inject(RemovalReviewService);
  const location: WorkspaceLocation = { projectId: 'project', levelIndex: 1, nodeId: 'node' };

  dialogs.isPending.set(true);
  await review.inspect(location);

  expect(navigate).not.toHaveBeenCalled();
  expect(dialogs.current()).not.toBeNull();

  dialogs.isPending.set(false);
  const failure: Error = new Error('Navigation failed');

  navigate.mockRejectedValueOnce(failure);
  await review.inspect(location);

  expect(reportError).toHaveBeenCalledExactlyOnceWith(failure);
  expect(dialogs.current()).toBeNull();
  expect(open).not.toHaveBeenCalled();
});

it('keeps the editor navigation history for node and property jumps from a removal preview', async (): Promise<void> => {
  current.set({ modelId: 'model', nodeId: 'origin', attributeId: 'origin-property' });
  const dialogs: DialogService = TestBed.inject(DialogService);
  const review: RemovalReviewService = TestBed.inject(RemovalReviewService);
  const node: WorkspaceLocation = { projectId: 'project', levelIndex: 1, nodeId: 'destination' };

  await review.inspect(node);

  expect(inspect).toHaveBeenCalledExactlyOnceWith(node, undefined);
  expect(closeEditor).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  expect(dialogs.current()).toBeNull();

  dialogs.open(PreviewDialog);
  const property: WorkspaceLocation = { ...node, attributeId: 'destination-property' };

  await review.inspect(property);

  expect(inspect).toHaveBeenLastCalledWith(property, 'destination-property');
  expect(setSection).toHaveBeenCalledExactlyOnceWith('properties');
  expect(propertyFocus()).toBe('destination-property');
  expect(dialogs.current()).toBeNull();
});

it('opens a relationship in the graph after closing the editor and retains the model-validation hint', async (): Promise<void> => {
  current.set({ modelId: 'model', nodeId: 'origin', attributeId: null });
  const actions: ActionFeedbackService = TestBed.inject(ActionFeedbackService);
  const findings: string = actions.publish({
    owner: 'model-validation',
    title: 'Findings',
    description: 'Check model',
    severity: 'warning',
    label: 'View',
    run: (): void => undefined,
    cancel: (): void => undefined,
  });
  const location: WorkspaceLocation = { projectId: 'project', levelIndex: 1, nodeId: 'destination', relationId: 'relationship' };

  await TestBed.inject(RemovalReviewService).inspect(location);

  expect(closeEditor).toHaveBeenCalledOnce();
  expect(navigate).toHaveBeenCalledExactlyOnceWith(location);
  expect(inspect).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  expect(TestBed.inject(DialogService).current()).toBeNull();
  expect(actions.current()?.id).toBe(findings);
});
