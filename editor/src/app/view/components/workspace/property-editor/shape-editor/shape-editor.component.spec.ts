import { Component, signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { RAMEN_ELEMENT, type AnnotationShape } from '@ramen-suite/core/ramen';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ShapeEditorComponent } from './shape-editor.component';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { ApplicationState } from '../../../../../states/application.state';
import { createTestWorkspace } from '../../../../../../testing/workspace';
import { fixtureHost, requireElement, stubResizeObserver, typeInto } from '../../../../../../testing/dom';

@Component({
  imports: [ShapeEditorComponent],
  template: '<nori-shape-editor [active]="active()" [canActivate]="canActivate" (activated)="active.set(true)" />',
})
class AnnotationView {
  public readonly active: WritableSignal<boolean> = signal(false);
  public readonly allowActivation: WritableSignal<boolean> = signal(true);
  public readonly canActivate: () => boolean = (): boolean => this.allowActivation();
}

beforeEach((): void => {
  stubResizeObserver();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: ApplicationState, useValue: { isMotionEnabled: (): boolean => false } }],
  });
  createTestWorkspace();
  const workspace: WorkspaceService = TestBed.inject(WorkspaceService);
  const owner: ReturnType<typeof workspace.store.getDraft> = workspace.store.getDraft();
  const node: ReturnType<typeof owner.createNode>['element'] = owner.createNode({
    name: 'Notes',
    refines: RAMEN_ELEMENT.ANNOTATION,
  }).element;

  owner.createAnnotationShape({ node, type: 'paragraph', description: 'A paragraph.', relations: [] });
  owner.createAnnotationShape({ node, type: 'comment', relations: [] });
  workspace.store.notifyChange();
  workspace.store.setCurrentNodeId(node.id);
});

afterEach((): void => {
  vi.unstubAllGlobals();
});

function annotationButton(host: HTMLElement, name: string): HTMLButtonElement {
  const button: HTMLButtonElement | undefined = [...host.querySelectorAll<HTMLButtonElement>('button')].find(
    (item: HTMLButtonElement): boolean => (item.getAttribute('aria-label') ?? item.textContent.trim()) === name,
  );

  if (!button) throw new Error('Missing annotation: ' + name);

  return button;
}

it('respects the parent draft guard before opening an annotation and displays its saved definition', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationView> = TestBed.createComponent(AnnotationView);

  fixture.componentInstance.allowActivation.set(false);
  await fixture.whenStable();
  const host: HTMLElement = fixtureHost(fixture);

  annotationButton(host, 'paragraph').click();
  await fixture.whenStable();

  expect(host.querySelector('#annotation-name')).toBeNull();
  fixture.componentInstance.allowActivation.set(true);
  annotationButton(host, 'paragraph').click();
  await fixture.whenStable();

  expect(fixture.componentInstance.active()).toBe(true);
  expect(requireElement(host, '#annotation-name', HTMLInputElement).value).toBe('paragraph');
  expect(requireElement(host, 'textarea', HTMLTextAreaElement).value).toBe('A paragraph.');
});

it('shows the shared empty-search state and restores annotations when the query is cleared', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationView> = TestBed.createComponent(AnnotationView);

  await fixture.whenStable();
  const host: HTMLElement = fixtureHost(fixture);

  typeInto(host, 'input[type=search]', 'no-such-type');
  await fixture.whenStable();

  expect(requireElement(host, '[role=status]', HTMLElement).textContent).toContain('No matching annotations.');
  typeInto(host, 'input[type=search]', '');
  await fixture.whenStable();

  expect(annotationButton(host, 'paragraph').disabled).toBe(false);
  expect(annotationButton(host, 'comment').disabled).toBe(false);
  expect(host.querySelector('[role=status]')).toBeNull();
});

it('rejects a conflicting type name without changing the saved annotations', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationView> = TestBed.createComponent(AnnotationView);

  await fixture.whenStable();
  const host: HTMLElement = fixtureHost(fixture);

  annotationButton(host, 'paragraph').click();
  await fixture.whenStable();
  typeInto(host, '#annotation-name', 'comment');
  requireElement(host, '#annotation-name', HTMLInputElement).dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();

  expect(requireElement(host, '#annotation-name', HTMLInputElement).getAttribute('aria-invalid')).toBe('true');
  expect(
    TestBed.inject(WorkspaceService)
      .store.getDraft()
      .getAnnotationShapes()
      .map((shape: AnnotationShape): string => shape.type)
      .sort(),
  ).toEqual(['comment', 'paragraph']);
});
