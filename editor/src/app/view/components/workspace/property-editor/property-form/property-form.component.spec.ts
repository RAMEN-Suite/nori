import { signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { DataTypes, type Attribute, type Node } from '@ramen-suite/core/model';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { FieldValidationError } from '../../../../../models/field-validation-error';
import { NotificationService } from '../../../../../services/interaction/notification.service';
import { ProjectService } from '../../../../../services/projects/project.service';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { PropertyFormComponent } from './property-form.component';
import { provideEnglishTranslations } from '../../../../../../testing/translations';
import { requireElement, stubResizeObserver } from '../../../../../../testing/dom';

beforeEach((): void => {
  stubResizeObserver();
  TestBed.configureTestingModule({
    providers: [
      provideEnglishTranslations(),
      { provide: ProjectService, useValue: {} },
      {
        provide: WorkspaceService,
        useValue: {
          queries: {
            dataTypeSuggestions: (): readonly never[] => [],
            resolveTypeLabel: (): string => 'String',
            currentNode: (): null => null,
            inheritedAttributes: (): Map<string, never> => new Map<string, never>(),
          },
          store: { currentLevelIndex: (): number => 1 },
        },
      },
    ],
  });
});

afterEach((): void => {
  vi.unstubAllGlobals();
});

it('opens an existing property without submitting it and submits after a usage toggle', async (): Promise<void> => {
  const fixture: ComponentFixture<PropertyFormComponent> = TestBed.createComponent(PropertyFormComponent);
  const attribute: Attribute = {
    id: 'property',
    name: 'title',
    typeId: DataTypes.String,
    bounds: { lowerBound: 0, upperBound: 1 },
    isReadOnly: true,
  };
  const submit: ReturnType<typeof vi.fn<() => void>> = vi.fn<() => void>();

  fixture.componentRef.setInput('currentAttribute', attribute);
  fixture.componentRef.setInput('autoSave', true);
  fixture.componentRef.setInput('hideDefinition', true);
  fixture.componentInstance.submitRequested.subscribe(submit);
  await fixture.whenStable();

  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const toggle: HTMLInputElement | null = host.querySelector('#property-control-readonly');

  expect(toggle?.checked).toBe(true);
  expect(submit).not.toHaveBeenCalled();

  toggle?.click();
  await fixture.whenStable();

  expect(submit).toHaveBeenCalledTimes(1);
});

it('keeps unfinished validation inputs when switching settings pages', async (): Promise<void> => {
  const fixture: ComponentFixture<PropertyFormComponent> = TestBed.createComponent(PropertyFormComponent);

  fixture.componentRef.setInput('currentAttribute', {
    id: 'property',
    name: 'title',
    typeId: DataTypes.String,
    bounds: { lowerBound: 0, upperBound: 1 },
  });
  fixture.componentRef.setInput('tabbed', true);
  fixture.componentRef.setInput('hideDefinition', true);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(host.querySelector('textarea')).not.toBeNull();

  settingsTab(host, 'Validation rules').click();
  await fixture.whenStable();
  const minimum: HTMLInputElement | null = host.querySelector('input[aria-label="Minimum"]');
  const maximum: HTMLInputElement | null = host.querySelector('input[aria-label="Maximum"]');

  if (!minimum || !maximum) throw new Error('Missing range inputs');

  minimum.value = '5';
  minimum.dispatchEvent(new Event('input', { bubbles: true }));
  maximum.value = '2';
  maximum.dispatchEvent(new Event('input', { bubbles: true }));
  await fixture.whenStable();
  settingsTab(host, 'General').click();
  await fixture.whenStable();
  settingsTab(host, 'Validation rules').click();
  await fixture.whenStable();

  expect(host.querySelector('input[aria-label="Minimum"]')).toBe(minimum);
  expect(minimum.value).toBe('5');
  expect(maximum.value).toBe('2');

  fixture.componentRef.setInput('editable', false);
  await fixture.whenStable();
  settingsTab(host, 'General').click();
  await fixture.whenStable();

  expect(settingsTab(host, 'General').getAttribute('aria-selected')).toBe('true');
});

it('omits the validation page when the data type has no configurable or imported rules', async (): Promise<void> => {
  const fixture: ComponentFixture<PropertyFormComponent> = TestBed.createComponent(PropertyFormComponent);

  fixture.componentRef.setInput('currentAttribute', {
    id: 'property',
    name: 'published',
    typeId: DataTypes.Boolean,
    bounds: { lowerBound: 0, upperBound: 1 },
  });
  fixture.componentRef.setInput('tabbed', true);
  fixture.componentRef.setInput('hideDefinition', true);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  expect([...host.querySelectorAll('[role="tab"]')].map((tab: Element): string | null => tab.textContent.trim())).toEqual([
    'General',
  ]);
});

function settingsTab(host: HTMLElement, name: string): HTMLElement {
  const tab: HTMLElement | undefined = [...host.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (item: HTMLElement): boolean => item.textContent.trim() === name,
  );

  if (!tab) throw new Error('Missing tab: ' + name);

  return tab;
}

it('checks identifier conflicts within the annotation shape rather than its node', async (): Promise<void> => {
  const attribute: Attribute = {
    id: 'property',
    name: 'identifier',
    typeId: DataTypes.String,
    bounds: { lowerBound: 1, upperBound: 1 },
  };
  const shapeProperties: WritableSignal<readonly Attribute[]> = signal([attribute]);

  Object.assign(TestBed.inject(WorkspaceService), {
    queries: {
      dataTypeSuggestions: (): readonly never[] => [],
      resolveTypeLabel: (): string => 'String',
      currentNode: (): Pick<Node, 'attributes'> => ({ attributes: [{ ...attribute, id: 'node-key', isKey: true }] }),
      inheritedAttributes: (): Map<string, never> => new Map<string, never>(),
    },
    store: {
      currentLevelIndex: (): number => 1,
      getDraft: (): { getAnnotationShapes: () => readonly { id: string; properties: readonly Attribute[] }[] } => ({
        getAnnotationShapes: (): readonly { id: string; properties: readonly Attribute[] }[] => [
          { id: 'shape', properties: shapeProperties() },
        ],
      }),
    },
  });
  const fixture: ComponentFixture<PropertyFormComponent> = TestBed.createComponent(PropertyFormComponent);

  fixture.componentRef.setInput('shapeId', 'shape');
  fixture.componentRef.setInput('currentAttribute', attribute);
  fixture.componentRef.setInput('hideDefinition', true);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const identifier: HTMLInputElement = requireElement(host, '#property-control-key', HTMLInputElement);

  expect(identifier.disabled).toBe(false);

  shapeProperties.set([attribute, { ...attribute, id: 'shape-key', name: 'otherIdentifier', isKey: true }]);
  await fixture.whenStable();

  expect(identifier.disabled).toBe(true);
});

it('keeps known field errors inline across the entire option row even in a settings dialog', async (): Promise<void> => {
  const workspace: WorkspaceService = TestBed.inject(WorkspaceService);

  Object.assign(workspace, {
    context: (): { projectId: string; modelId: string } => ({ projectId: 'project', modelId: 'model' }),
    isCurrent: (): boolean => true,
    store: Object.assign(workspace.store, { currentNodeId: (): string => 'node', currentLevelIndex: (): number => 1 }),
    actions: { updateAttribute: vi.fn().mockRejectedValue(new FieldValidationError('maximum', 'Exceeds inherited limit.')) },
  });
  const status: ReturnType<typeof vi.spyOn> = vi.spyOn(TestBed.inject(NotificationService), 'show');
  const fixture: ComponentFixture<PropertyFormComponent> = TestBed.createComponent(PropertyFormComponent);

  fixture.componentRef.setInput('currentAttribute', {
    id: 'property',
    name: 'references',
    typeId: DataTypes.String,
    bounds: { lowerBound: 0, upperBound: -1 },
  });
  fixture.componentRef.setInput('hideDefinition', true);
  fixture.componentRef.setInput('statusErrors', true);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const toggle: HTMLInputElement = requireElement(host, '#property-control-readonly', HTMLInputElement);

  toggle.click();
  await fixture.whenStable();
  await fixture.componentInstance.commit();
  await fixture.whenStable();
  const error: HTMLElement | null = host.querySelector('#property-error-maximum');

  expect(error?.textContent).toContain('Exceeds inherited limit.');
  expect(error?.classList.contains('nori-field-error')).toBe(true);
  expect(error?.parentElement?.classList.contains('nori-field-row')).toBe(true);
  expect(error?.parentElement?.classList.contains('has-field-error')).toBe(true);
  expect(error?.closest('.property-option-text')).toBeNull();
  expect(status).not.toHaveBeenCalled();
});
