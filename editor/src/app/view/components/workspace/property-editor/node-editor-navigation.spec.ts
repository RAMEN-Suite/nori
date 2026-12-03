import { Component, DestroyRef, signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { beforeEach, expect, it, vi } from 'vitest';

import { type AnnotationSourceSelection } from '../../../../models/annotation-source-selection';
import { type WorkspaceLocation } from '../../../../models/workspace-location';
import { ProjectService } from '../../../../services/projects/project.service';
import { PropertyEditingService } from '../../../../services/workspace/editing/property-editing.service';
import { NodeEditorNavigation, type NavigationFocus } from './node-editor-navigation';

@Component({ template: '' })
class NavigationView {}

type Selection = ReturnType<PropertyEditingService['current']>;
type NavigationHost = ConstructorParameters<typeof NodeEditorNavigation>[4];
const origin: NonNullable<Selection> = { modelId: 'model', nodeId: 'annotation', attributeId: null };
const annotation: AnnotationSourceSelection = { modelId: 'model', shapeId: 'paragraph', property: null };
const location: WorkspaceLocation = { projectId: 'project', levelIndex: 1, nodeId: 'text' };
const current: WritableSignal<Selection> = signal(origin);
const busy: WritableSignal<boolean> = signal(false);
const inspect: ReturnType<typeof vi.fn<PropertyEditingService['inspect']>> = vi.fn<PropertyEditingService['inspect']>();
const remember: ReturnType<typeof vi.fn<PropertyEditingService['rememberAnnotation']>> =
  vi.fn<PropertyEditingService['rememberAnnotation']>();
const back: ReturnType<typeof vi.fn<PropertyEditingService['back']>> = vi.fn<PropertyEditingService['back']>();
const report: ReturnType<typeof vi.fn<(error: unknown) => void>> = vi.fn<(error: unknown) => void>();
let pending: Promise<void> = Promise.resolve();

beforeEach((): void => {
  vi.resetAllMocks();
  pending = Promise.resolve();
  current.set(origin);
  busy.set(false);
  inspect.mockImplementation((): Promise<boolean> => {
    current.set({ modelId: 'model', nodeId: 'text', attributeId: null });

    return Promise.resolve(true);
  });
  back.mockImplementation((): Promise<boolean> => {
    current.set(origin);

    return Promise.resolve(true);
  });
  TestBed.configureTestingModule({
    providers: [
      {
        provide: PropertyEditingService,
        useValue: {
          current,
          inspect,
          rememberAnnotation: remember,
          setSection: vi.fn<PropertyEditingService['setSection']>(),
          back,
          previous: signal({ selection: origin, url: '/origin', name: 'Annotation', section: 'shapes' as const }),
        } satisfies Pick<
          PropertyEditingService,
          'current' | 'inspect' | 'rememberAnnotation' | 'setSection' | 'back' | 'previous'
        >,
      },
      { provide: ProjectService, useValue: { reportError: report } },
    ],
  });
});

function create(): { fixture: ComponentFixture<NavigationView>; navigator: NodeEditorNavigation; host: NavigationHost } {
  const fixture: ComponentFixture<NavigationView> = TestBed.createComponent(NavigationView);
  const host: NavigationHost = {
    runWithCleanDraft: (action: () => void | Promise<void>): void => {
      pending = Promise.resolve(action());
    },
    isBusy: busy,
    captureAnnotation: vi.fn<() => AnnotationSourceSelection | null | undefined>().mockReturnValue(annotation),
    focus: vi.fn<(target: NavigationFocus) => boolean>().mockReturnValue(true),
    revealDetail: vi.fn(),
  };
  const navigator: NodeEditorNavigation = new NodeEditorNavigation(
    TestBed.inject(PropertyEditingService),
    TestBed.inject(ProjectService),
    fixture.componentRef.injector,
    fixture.componentRef.injector.get(DestroyRef),
    host,
  );

  return { fixture, navigator, host };
}

async function settle(fixture: ComponentFixture<NavigationView>): Promise<void> {
  await Promise.resolve();
  fixture.detectChanges();
  await fixture.whenStable();
  await pending;
}

it('restores the originating annotation after visiting a source node and returning', async (): Promise<void> => {
  const { fixture, navigator, host }: ReturnType<typeof create> = create();

  navigator.inspectSource(location);
  await settle(fixture);

  expect(current()?.nodeId).toBe('text');
  expect(host.revealDetail).toHaveBeenCalledOnce();
  navigator.travel('back');
  await settle(fixture);

  expect(current()).toEqual(origin);
  expect(host.focus).toHaveBeenLastCalledWith({ kind: 'annotation', selection: annotation });
  expect(report).not.toHaveBeenCalled();
});

it('keeps the previous annotation bookmark when the annotation view is not rendered', (): void => {
  const { navigator, host }: ReturnType<typeof create> = create();

  navigator.rememberAnnotationSelection();
  vi.spyOn(host, 'captureAnnotation').mockReturnValue(undefined);
  navigator.rememberAnnotationSelection();

  expect(remember).toHaveBeenCalledExactlyOnceWith(annotation);
});

it('does not navigate while an edit is pending and reports a failed navigation without moving focus', async (): Promise<void> => {
  const { fixture, navigator, host }: ReturnType<typeof create> = create();

  busy.set(true);
  navigator.inspect(location);
  await settle(fixture);

  expect(inspect).not.toHaveBeenCalled();
  busy.set(false);
  const failure: Error = new Error('Navigation failed');

  inspect.mockRejectedValueOnce(failure);
  navigator.inspect(location);
  await settle(fixture);

  expect(report).toHaveBeenCalledExactlyOnceWith(failure);
  expect(host.revealDetail).not.toHaveBeenCalled();
  expect(navigator.isSwitching()).toBe(false);
});

it('abandons focus restoration if its view is destroyed during navigation', async (): Promise<void> => {
  const { fixture, navigator, host }: ReturnType<typeof create> = create();
  let finish: (value: boolean) => void = (): void => {
    throw new Error('Navigation has not started');
  };

  inspect.mockImplementationOnce(
    (): Promise<boolean> =>
      new Promise((resolve: (value: boolean) => void): void => {
        finish = resolve;
      }),
  );
  navigator.inspect(location);
  fixture.destroy();
  finish(true);
  await pending;

  expect(host.focus).not.toHaveBeenCalled();
  expect(host.revealDetail).not.toHaveBeenCalled();
  expect(report).not.toHaveBeenCalled();
});
