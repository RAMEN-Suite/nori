import { signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { DataTypes, ModelFactory, type Attribute, type Model, type Diagnostic } from '@ramen-suite/core/model';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import en from '../../../../../i18n/en.json';
import de from '../../../../../i18n/de.json';
import { FieldValidationError } from '../../../../../models/field-validation-error';
import { type InheritedAttribute } from '../../../../../models/workspace-details';
import { DialogService } from '../../../../../services/interaction/dialog.service';
import { ProjectService } from '../../../../../services/projects/project.service';
import { PropertyEditingService } from '../../../../../services/workspace/editing/property-editing.service';
import { AnnotationPropertySharingService } from '../../../../../services/workspace/workflows/annotation-property-sharing.service';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { PropertyListComponent } from './property-list.component';
import { requireElement, stubResizeObserver, typeInto } from '../../../../../../testing/dom';
import { provideEnglishTranslations } from '../../../../../../testing/translations';

type NameError = (nodeId: string, input: unknown, allowReplacement: boolean) => string | null;

const title: Attribute = { id: 'property', name: 'title', typeId: DataTypes.String, bounds: { lowerBound: 0, upperBound: 1 } };
const NEW_NAME: string = '[data-new-property]';
const ROW_NAME: string = '[data-property-id="property"] .name-field input';

const create: ReturnType<typeof vi.fn<(nodeId: string, input: unknown) => Promise<unknown>>> = vi.fn();
const update: ReturnType<typeof vi.fn<(nodeId: string, id: string, patch: unknown) => Promise<void>>> = vi.fn();
const rename: ReturnType<typeof vi.fn<(nodeId: string, property: Attribute, name: string) => Promise<boolean>>> = vi.fn();
const nameError: ReturnType<typeof vi.fn<NameError>> = vi.fn<NameError>();
const needsConfirmation: ReturnType<typeof vi.fn<() => boolean>> = vi.fn<() => boolean>();
const report: ReturnType<typeof vi.fn<(error: unknown) => void>> = vi.fn<(error: unknown) => void>();
const attributes: WritableSignal<readonly Attribute[]> = signal([]);
const inherited: WritableSignal<ReadonlyMap<string, readonly InheritedAttribute[]>> = signal(new Map());

const importedModels: WritableSignal<readonly Model[]> = signal([]);
const diagnostics: WritableSignal<readonly Diagnostic[]> = signal([]);

function sharingMock(): object {
  return {
    nameError,
    needsConfirmation,
    rename,
    create: async (nodeId: string, inputs: readonly unknown[]): Promise<readonly unknown[] | null> => {
      const property: unknown = await create(nodeId, inputs[0]);

      return property === null ? null : [property];
    },
  };
}

function workspaceMock(): object {
  return {
    context: (): object => ({ projectId: 'project', modelId: 'model' }),
    isCurrent: (): boolean => true,
    store: {
      currentNodeId: (): string => 'node',
      currentModel: (): object => ({ id: 'model' }),
      currentLevelIndex: (): number => 1,
      models: importedModels,
      getModels: importedModels,
    },
    queries: {
      isNodeEditable: (): boolean => true,
      currentNode: (): object => ({ attributes: attributes() }),
      inheritedAttributes: (): ReadonlyMap<string, readonly InheritedAttribute[]> => inherited(),
      nodeOwner: (): null => null,
      dataTypeSuggestions: (): readonly never[] => [],
      resolveTypeLabel: (typeId: string): string => typeId,
      validation: (): { diagnostics: readonly Diagnostic[] } => ({ diagnostics: diagnostics() }),
    },
    actions: { updateAttribute: update, reorderAttributes: vi.fn() },
  };
}

beforeEach((): void => {
  vi.clearAllMocks();
  stubResizeObserver();
  attributes.set([]);
  importedModels.set([]);
  diagnostics.set([]);
  inherited.set(new Map());
  nameError.mockReturnValue(null);
  needsConfirmation.mockReturnValue(false);
  rename.mockImplementation(async (nodeId: string, property: Attribute, name: string): Promise<boolean> => {
    await update(nodeId, property.id, { name });

    return true;
  });
  TestBed.configureTestingModule({
    providers: [
      provideEnglishTranslations(),
      { provide: AnnotationPropertySharingService, useValue: sharingMock() },
      { provide: DialogService, useValue: {} },
      { provide: PropertyEditingService, useValue: { current: (): null => null, select: vi.fn() } },
      { provide: ProjectService, useValue: { reportError: report } },
      { provide: WorkspaceService, useValue: workspaceMock() },
    ],
  });
});

afterEach((): void => {
  vi.unstubAllGlobals();
});

async function render(): Promise<{ fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement }> {
  const fixture: ComponentFixture<PropertyListComponent> = TestBed.createComponent(PropertyListComponent);

  await fixture.whenStable();

  return { fixture, host: fixture.nativeElement as HTMLElement };
}

async function type(fixture: ComponentFixture<PropertyListComponent>, selector: string, value: string): Promise<void> {
  typeInto(fixture.nativeElement as HTMLElement, selector, value);
  await fixture.whenStable();
}

async function pressEnter(fixture: ComponentFixture<PropertyListComponent>, selector: string): Promise<void> {
  const input: HTMLInputElement = requireElement(fixture.nativeElement as HTMLElement, selector, HTMLInputElement);

  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  await fixture.whenStable();
}

function errorText(host: HTMLElement, id: string): string | null {
  return host.querySelector(`#${id}`)?.textContent.trim() ?? null;
}

it.each([new Error('Model validation rejected text.'), new FieldValidationError('name', 'Name is already used.')])(
  'keeps a creation failure at the new property draft instead of global feedback: %s',
  async (failure: Error): Promise<void> => {
    create.mockRejectedValueOnce(failure);
    const { fixture, host }: { fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement } = await render();

    await type(fixture, NEW_NAME, 'text');
    await pressEnter(fixture, NEW_NAME);

    await vi.waitFor((): void => expect(errorText(host, 'new-property-error')).toContain(failure.message));
    expect(create).toHaveBeenCalledTimes(1);
    expect(requireElement(host, NEW_NAME, HTMLInputElement).value).toBe('text');
    expect(report).not.toHaveBeenCalled();
  },
);

it('keeps a rejected rename at the property row', async (): Promise<void> => {
  attributes.set([title]);
  update.mockRejectedValueOnce(new Error('Property update rejected by model.'));
  const { fixture, host }: { fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement } = await render();

  await type(fixture, ROW_NAME, 'text');
  await pressEnter(fixture, ROW_NAME);

  await vi.waitFor((): void =>
    expect(errorText(host, 'property-row-error-property')).toContain('Property update rejected by model.'),
  );
  expect(update).toHaveBeenCalledTimes(1);
  expect(requireElement(host, ROW_NAME, HTMLInputElement).getAttribute('aria-invalid')).toBe('true');
  expect(report).not.toHaveBeenCalled();
});

it('removes a property even while its rename draft is invalid', async (): Promise<void> => {
  attributes.set([title]);
  update.mockRejectedValueOnce(new Error('Invalid name.'));
  const { fixture, host }: { fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement } = await render();
  const removed: ReturnType<typeof vi.fn<(property: Attribute) => void>> = vi.fn();

  fixture.componentInstance.remove.subscribe(removed);
  await type(fixture, ROW_NAME, 'text');
  await pressEnter(fixture, ROW_NAME);

  await vi.waitFor((): void => expect(errorText(host, 'property-row-error-property')).toContain('Invalid name.'));

  requireElement(host, 'button[aria-label="Remove title"]', HTMLButtonElement).click();

  await vi.waitFor((): void => expect(removed).toHaveBeenCalledExactlyOnceWith(title));

  await fixture.whenStable();

  expect(errorText(host, 'property-row-error-property')).toBeNull();
  expect(fixture.componentInstance.canLeave()).toBe(true);
});

it('shows duplicate and empty names while typing without saving', async (): Promise<void> => {
  attributes.set([{ ...title, id: 'other', name: 'taken' }, title]);
  const { fixture, host }: { fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement } = await render();

  await type(fixture, ROW_NAME, 'taken');

  expect(errorText(host, 'property-row-error-property')).toBe(en.editor.propertyNameTaken);

  await type(fixture, ROW_NAME, '');

  expect(errorText(host, 'property-row-error-property')).toBe(en.editor.propertyNameRequired);

  await type(fixture, ROW_NAME, 'different');

  expect(errorText(host, 'property-row-error-property')).toBeNull();
  expect(update).not.toHaveBeenCalled();
});

it('rejects a new name that an inherited property already uses', async (): Promise<void> => {
  const uuid: Attribute = { ...title, id: 'base-property', name: 'uuid' };

  inherited.set(
    new Map([['base', [{ modelId: 'base-model', levelIndex: 0, nodeId: 'base', nodeName: 'Base', attribute: uuid }]]]),
  );
  const { fixture, host }: { fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement } = await render();

  await type(fixture, NEW_NAME, 'uuid');

  expect(errorText(host, 'new-property-error')).toBe(en.editor.propertyNameTaken);

  await type(fixture, NEW_NAME, 'identifier');

  expect(errorText(host, 'new-property-error')).toBeNull();
  expect(create).not.toHaveBeenCalled();
});

it('creates a conflicting shape property only through the review action', async (): Promise<void> => {
  nameError.mockImplementation((_nodeId: string, _input: unknown, allowReplacement: boolean): string | null =>
    allowReplacement ? null : 'Review the shape replacement.',
  );
  needsConfirmation.mockReturnValue(true);
  create.mockResolvedValueOnce(null);
  const { fixture, host }: { fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement } = await render();

  await type(fixture, NEW_NAME, 'text');

  expect(errorText(host, 'new-property-error')).toContain('Review the shape replacement.');

  await pressEnter(fixture, NEW_NAME);

  expect(create).not.toHaveBeenCalled();

  requireElement(host, '#new-property-error [data-review-replacement]', HTMLButtonElement).click();

  await vi.waitFor((): void => expect(create).toHaveBeenCalledTimes(1));

  await fixture.whenStable();

  expect(requireElement(host, NEW_NAME, HTMLInputElement).value).toBe('text');
  expect(errorText(host, 'new-property-error')).toContain('Review the shape replacement.');
});

it('keeps the rename draft and its conflict when the replacement review is cancelled', async (): Promise<void> => {
  attributes.set([{ ...title, name: 'value' }]);
  nameError.mockImplementation((_nodeId: string, _input: unknown, allowReplacement: boolean): string | null =>
    allowReplacement ? null : 'Review the shape replacement.',
  );
  needsConfirmation.mockReturnValue(true);
  rename.mockResolvedValue(false);
  const { fixture, host }: { fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement } = await render();

  await type(fixture, ROW_NAME, 'text');
  requireElement(host, '#property-row-error-property [data-review-replacement]', HTMLButtonElement).click();

  await vi.waitFor((): void => expect(rename).toHaveBeenCalledTimes(1));

  await fixture.whenStable();

  expect(requireElement(host, ROW_NAME, HTMLInputElement).value).toBe('text');
  expect(errorText(host, 'property-row-error-property')).toContain('Review the shape replacement.');
  expect(update).not.toHaveBeenCalled();
});

it('counts supplementary Unicode letters as single characters', async (): Promise<void> => {
  const name: string = '𐐨'.repeat(40);
  const { fixture, host }: { fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement } = await render();

  await type(fixture, NEW_NAME, name);

  expect(errorText(host, 'new-property-error')).toBeNull();

  await type(fixture, NEW_NAME, name + 'a');

  expect(errorText(host, 'new-property-error')).toBe(en.editor.propertyNameTooLong.replace('{{maximum}}', '40'));
});

it.each([
  ['ATTRIBUTE_NAME_DUPLICATE', 'duplicateProperty'],
  ['ATTRIBUTE_NAME_SHADOWS_SUPERTYPE', 'inheritedProperty'],
  ['ATTRIBUTE_BOUNDS_INVALID', 'propertyBounds'],
  ['FUTURE_ATTRIBUTE_ERROR', 'other'],
])(
  'translates imported %s errors without redundant context and updates them when the language changes',
  async (code: string, guidance: string): Promise<void> => {
    const model: Model = ModelFactory.createRootModel({ id: 'model', name: 'Edition', uri: 'urn:test:model', version: '1.0.0' });

    model.id = 'model';
    model.classifiers = [{ kind: 'Node', id: 'node', name: 'Text', superTypes: [], attributes: [title] }];
    attributes.set([title]);
    importedModels.set([model]);
    diagnostics.set([
      {
        code,
        severity: 'error',
        ref: title.id,
        path: '/models/model/classifiers/0/attributes/0',
        message: "English Core error on node 'InternalNodeId0001'.",
      },
    ]);
    const { fixture, host }: { fixture: ComponentFixture<PropertyListComponent>; host: HTMLElement } = await render();
    const copy: Readonly<Record<string, { description: string }>> = en.validation.guidance;

    expect(host.querySelector('[role="alert"]')?.textContent.trim()).toBe(copy[guidance]?.description);
    expect(host.textContent).not.toContain('InternalNodeId0001');
    expect(host.textContent).not.toContain('English Core error');

    const translations: TranslocoService = TestBed.inject(TranslocoService);

    translations.setAvailableLangs(['en', 'de']);
    translations.setTranslation(de, 'de');
    translations.setActiveLang('de');
    await fixture.whenStable();
    const german: Readonly<Record<string, { description: string }>> = de.validation.guidance;

    expect(host.querySelector('[role="alert"]')?.textContent.trim()).toBe(german[guidance]?.description);
  },
);
