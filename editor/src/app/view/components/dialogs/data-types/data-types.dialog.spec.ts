import { signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import {
  type CreateDataTypeInput,
  type UpdateDataTypeInput,
  type DataType,
  type Model,
  type Classifier,
  type Literal,
  type DataTypeSuggestion,
  type Node,
} from '@ramen-suite/core/model';
import { RamenModel, RAMEN_MODEL, RAMEN_ELEMENT } from '@ramen-suite/core/ramen';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { provideTestConfirmation } from '../../../../../testing/dialogs';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { RemovalReviewService } from '../../../../services/workspace/workflows/removal-review.service';
import { ApplicationState } from '../../../../states/application.state';
import { DataTypesDialog } from './data-types.dialog';
import { requireElement, restoreNativeDialog, stubNativeDialog, stubResizeObserver } from '../../../../../testing/dom';
import { provideEnglishTranslations } from '../../../../../testing/translations';

let level: RamenModel;
let models: WritableSignal<readonly Model[]>;
const createType: ReturnType<typeof vi.fn<(input: CreateDataTypeInput, modelId?: string) => Promise<DataType>>> =
  vi.fn<(input: CreateDataTypeInput, modelId?: string) => Promise<DataType>>();
const updateType: ReturnType<typeof vi.fn<(id: string, input: UpdateDataTypeInput, modelId?: string) => Promise<void>>> =
  vi.fn<(id: string, input: UpdateDataTypeInput, modelId?: string) => Promise<void>>();

const changeBase: ReturnType<typeof vi.fn<(target: DataTypeSuggestion, baseType: string) => Promise<void>>> =
  vi.fn<(target: DataTypeSuggestion, baseType: string) => Promise<void>>();

function refreshModels(target: RamenModel): void {
  models.update((current: readonly Model[]): readonly Model[] => {
    const next: Map<string, Model> = new Map(current.map((model: Model): [string, Model] => [model.id, model]));

    for (const model of target.getModels()) next.set(model.id, model);

    return [...next.values()];
  });
}

function applyUpdate(id: string, input: UpdateDataTypeInput, modelId?: string): Promise<void> {
  const target: RamenModel = level.openLevel(modelId ?? level.getModel().id);

  target.updateDataType(id, input);
  refreshModels(target);

  return Promise.resolve();
}

beforeEach((): void => {
  stubResizeObserver();
  level = RamenModel.create('Edition');
  models = signal(level.getModels());
  createType.mockReset().mockImplementation((input: CreateDataTypeInput, modelId?: string): Promise<DataType> => {
    const target: RamenModel = level.openLevel(modelId ?? level.getModel().id);
    const created: DataType = target.createDataType(input).element;

    refreshModels(target);

    return Promise.resolve(created);
  });
  updateType.mockReset().mockImplementation(applyUpdate);
  changeBase.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      provideTestConfirmation(),
      provideEnglishTranslations(),
      { provide: ProjectService, useValue: { reportError: vi.fn() } },
      { provide: RemovalReviewService, useValue: { inspect: vi.fn() } },
      { provide: ApplicationState, useValue: { isMotionEnabled: signal(false) } },
      {
        provide: WorkspaceService,
        useValue: {
          context: (): { projectId: string; modelId: string } => ({ projectId: 'project', modelId: level.getModel().id }),
          isCurrent: (): boolean => true,
          store: {
            currentModel: (): Model => level.getModel(),
            models,
            getDraft: (id?: string): RamenModel => level.openLevel(id ?? level.getModel().id),
          },
          actions: { createDataType: createType, updateDataType: updateType, changeDataTypeBase: changeBase },
        },
      },
    ],
  });
});

afterEach((): void => {
  vi.unstubAllGlobals();
  restoreNativeDialog();
});

async function enter(fixture: ComponentFixture<DataTypesDialog>, selector: string, value: string): Promise<void> {
  const field: HTMLInputElement | HTMLTextAreaElement | null = (fixture.nativeElement as HTMLElement).querySelector(selector);

  if (!field) throw new Error('Field missing: ' + selector);

  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await fixture.whenStable();
}

async function existingType(): Promise<{ fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement }> {
  const type: DataType = level.createDataType({ name: 'EditorialStatus', baseType: 'String' }).element;

  models.set(level.getModels());
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);

  await fixture.whenStable();

  return { fixture, type, host: fixture.nativeElement as HTMLElement };
}

it('creates Unnamed immediately through the owning level, with no Save or Cancel actions', async (): Promise<void> => {
  const child: RamenModel = level.createNextLevel('Empty child');

  models.set(child.getModels());
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);

  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  host.querySelector<HTMLButtonElement>(`button[data-create-type-level="${child.getModel().id}"]`)?.click();
  await fixture.whenStable();

  await vi.waitFor((): void =>
    expect(host.querySelector('.editor-list-entry[aria-pressed=true]')?.textContent.trim()).toBe('Unnamed'),
  );
  expect(createType).toHaveBeenCalledWith({ name: 'Unnamed', baseType: 'String' }, child.getModel().id);
  expect(host.querySelector('button[type=submit]')).toBeNull();
  expect(host.querySelector('.data-types-actions')).toBeNull();

  await enter(fixture, 'input[name=typeName]', 'ChildCode');

  await vi.waitFor((): void =>
    expect(child.getModel().classifiers.some((type: Classifier): boolean => type.name === 'ChildCode')).toBe(true),
  );
  expect(updateType).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ name: 'ChildCode' }),
    child.getModel().id,
  );
  expect(TestBed.inject(WorkspaceService).store.currentModel()?.id).toBe(level.getModel().id);
});

it('saves name and description automatically after editing', async (): Promise<void> => {
  const { fixture, type, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();

  await enter(fixture, 'input[name=typeName]', 'StatusCode');
  await enter(fixture, '#data-type-description', 'Editorial status.');

  await vi.waitFor((): void => expect(level.getDataType(type.id)?.description).toBe('Editorial status.'));
  expect(level.getDataType(type.id)?.name).toBe('StatusCode');
  expect(host.querySelector<HTMLInputElement>('input[name=typeName]')?.value).toBe('StatusCode');
});

it('flushes valid edits on close even before the debounce finishes', async (): Promise<void> => {
  const { fixture, type }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();

  await enter(fixture, 'input[name=typeName]', 'SavedOnClose');
  fixture.destroy();

  await vi.waitFor((): void => expect(level.getDataType(type.id)?.name).toBe('SavedOnClose'));
});

it('keeps changes scoped to their original type when switching levels before saving', async (): Promise<void> => {
  const { fixture, type, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();
  const child: RamenModel = level.createNextLevel('Child');
  const other: DataType = child.createDataType({ name: 'ChildCode', baseType: 'String' }).element;

  models.set(child.getModels());
  await fixture.whenStable();
  await enter(fixture, 'input[name=typeName]', 'ParentCode');
  [...host.querySelectorAll<HTMLButtonElement>('.editor-list-entry')]
    .find((button: HTMLButtonElement): boolean => button.textContent.trim() === 'ChildCode')
    ?.click();
  await fixture.whenStable();
  await enter(fixture, 'input[name=typeName]', 'ChangedChild');

  await vi.waitFor((): void => expect(child.getDataType(other.id)?.name).toBe('ChangedChild'));
  expect(level.getDataType(type.id)?.name).toBe('ParentCode');
  expect(host.querySelector<HTMLInputElement>('input[name=typeName]')?.value).toBe('ChangedChild');
});

it('preserves newer typing while an earlier save is still in flight', async (): Promise<void> => {
  const { fixture, type, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();
  let release: (() => void) | undefined;
  const pending: Promise<void> = new Promise<void>((resolve: (value: void | PromiseLike<void>) => void): void => {
    release = resolve;
  });

  updateType.mockImplementationOnce(async (id: string, input: UpdateDataTypeInput, modelId?: string): Promise<void> => {
    await pending;
    await applyUpdate(id, input, modelId);
  });
  await enter(fixture, 'input[name=typeName]', 'FirstName');

  await vi.waitFor((): void => expect(updateType).toHaveBeenCalledTimes(1));

  await enter(fixture, 'input[name=typeName]', 'LatestName');
  release?.();

  await vi.waitFor((): void => expect(level.getDataType(type.id)?.name).toBe('LatestName'));
  expect(host.querySelector<HTMLInputElement>('input[name=typeName]')?.value).toBe('LatestName');
});

async function chooseBase(fixture: ComponentFixture<DataTypesDialog>, type: string): Promise<void> {
  fixture.debugElement
    .query(By.css('sui-select[arialabelledby="data-type-base-label"]'))
    .triggerEventHandler('valueChange', type);
  await fixture.whenStable();
}

function buttonByText(host: ParentNode, text: string): HTMLButtonElement {
  const button: HTMLButtonElement | undefined = [...host.querySelectorAll<HTMLButtonElement>('button')].find(
    (entry: HTMLButtonElement): boolean => entry.textContent.trim() === text,
  );

  if (!button) throw new Error('Missing button: ' + text);

  return button;
}

async function press(fixture: ComponentFixture<DataTypesDialog>, field: HTMLInputElement, key: string): Promise<void> {
  field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  await fixture.whenStable();
}

it('adds allowed values from their name, keeps focus in the new row and saves them as literals', async (): Promise<void> => {
  const { fixture, type, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();
  const name: HTMLInputElement | null = host.querySelector('input[aria-label="New value"]');

  if (!name) throw new Error('New value field missing');

  name.focus();
  await enter(fixture, 'input[aria-label="New value"]', 'final copy');
  expect(host.querySelector<HTMLInputElement>('input[aria-label="Stored value"]')?.value).toBe('final_copy');
  await press(fixture, name, 'Enter');

  await vi.waitFor((): void =>
    expect(level.getDataType(type.id)?.literals).toEqual([
      expect.objectContaining({ name: 'final copy', literal: 'final_copy' }),
    ]),
  );
  expect(name.value).toBe('');
  expect(document.activeElement).toBe(name);
  expect(level.getDataType(type.id)?.constraints ?? []).toEqual([]);
});

it('edits imported literals in place and keeps their ids', async (): Promise<void> => {
  const { fixture, type, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();

  level.updateDataType(type.id, { baseType: 'Integer' });
  const kept: Literal = level.createLiteral(type.id, { name: 'Gold', value: 100 }).element;

  level.createLiteral(type.id, { name: 'Silver', value: 70 });
  models.set(level.getModels());
  await fixture.whenStable();

  const values: HTMLInputElement[] = [...host.querySelectorAll<HTMLInputElement>('input[aria-label="Value"]')];
  const [first]: HTMLInputElement[] = values;

  if (!first) throw new Error('Value field missing');

  expect(values.map((field: HTMLInputElement): string => field.value)).toEqual(['100', '70']);

  await enter(fixture, 'input[aria-label="Value"]', '90');
  await press(fixture, first, 'Enter');

  await vi.waitFor((): void =>
    expect(level.getDataType(type.id)?.literals?.map((literal: Literal): number | undefined => literal.value)).toEqual([90, 70]),
  );
  expect(level.getDataType(type.id)?.literals?.[0]).toEqual(expect.objectContaining({ id: kept.id, name: 'Gold' }));
});

it('changes the stored type of a type without rules directly', async (): Promise<void> => {
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);

  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  host.querySelector<HTMLButtonElement>('button[data-create-type-level]')?.click();
  await fixture.whenStable();

  await vi.waitFor((): void => expect(createType).toHaveBeenCalledTimes(1));

  await chooseBase(fixture, 'Integer');

  await vi.waitFor((): void =>
    expect(
      level.getModel().classifiers.some((type: Classifier): boolean => type.kind === 'DataType' && type.baseType === 'Integer'),
    ).toBe(true),
  );
});

it('asks before a new stored type removes value rules and allowed values, then clears them in one save', async (): Promise<void> => {
  const { fixture, type, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();

  level.updateDataType(type.id, {
    constraints: [{ id: 'minimumRule00001', name: 'limits', language: 'json-schema', expression: { minLength: 2 } }],
  });
  level.createLiteral(type.id, { name: 'Draft', literal: 'draft' });
  models.set(level.getModels());
  await fixture.whenStable();
  stubNativeDialog();

  await chooseBase(fixture, 'Integer');
  expect(requireElement(host, 'dialog[open]', HTMLDialogElement).textContent).toContain(
    'Change EditorialStatus to Integer? The value rules and allowed values of this data type will be removed.',
  );

  buttonByText(requireElement(host, 'dialog[open]', HTMLDialogElement), 'Cancel').click();
  await fixture.whenStable();

  expect(host.querySelector('dialog[open]')).toBeNull();
  expect(updateType).not.toHaveBeenCalled();
  expect(level.getDataType(type.id)?.literals).toHaveLength(1);

  await chooseBase(fixture, 'Integer');
  buttonByText(requireElement(host, 'dialog[open]', HTMLDialogElement), 'Change type').click();
  await fixture.whenStable();

  await vi.waitFor((): void =>
    expect(changeBase).toHaveBeenCalledWith(expect.objectContaining({ dataTypeId: type.id }), 'Integer'),
  );
  expect(updateType).not.toHaveBeenCalled();
});

it('lists properties whose value rules a new stored type removes', async (): Promise<void> => {
  const { fixture, type, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();
  const node: Node = level.createNode({ name: 'Letter', refines: RAMEN_ELEMENT.CONTENT }).element;

  level.createAttribute(node, {
    name: 'status',
    typeId: type.id,
    constraints: [{ id: 'minimumRule00002', name: 'limits', language: 'json-schema', expression: { minLength: 2 } }],
  });
  models.set(level.getModels());
  await fixture.whenStable();
  stubNativeDialog();

  await chooseBase(fixture, 'Integer');
  const dialog: HTMLDialogElement = requireElement(host, 'dialog[open]', HTMLDialogElement);

  expect(dialog.textContent).toContain(
    'Change EditorialStatus to Integer? Value rules of properties using this data type will be removed.',
  );
  expect(dialog.textContent).toContain('1 property loses its value rules');
  expect(updateType).not.toHaveBeenCalled();
});

it('keeps imported definitions read-only', async (): Promise<void> => {
  const { fixture, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();

  [...host.querySelectorAll<HTMLButtonElement>('.editor-list-entry')]
    .find((button: HTMLButtonElement): boolean => button.textContent.trim() === 'UUID')
    ?.click();
  await fixture.whenStable();

  expect(host.querySelector('fieldset')?.disabled).toBe(true);
  expect(host.querySelector<HTMLTextAreaElement>('#data-type-description')?.value).toContain('A universally unique identifier');
  expect(updateType).not.toHaveBeenCalled();
});

it('reports failed saves and retries when the user changes the value', async (): Promise<void> => {
  const { fixture, type }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();

  updateType.mockRejectedValueOnce(new Error('Storage unavailable'));
  await enter(fixture, 'input[name=typeName]', 'FirstName');

  await vi.waitFor((): void => expect(TestBed.inject(DialogService).error()).toBe('Storage unavailable'));

  await enter(fixture, 'input[name=typeName]', 'SecondName');

  await vi.waitFor((): void => expect(level.getDataType(type.id)?.name).toBe('SecondName'));
  expect(TestBed.inject(DialogService).error()).toBeNull();
});

it('selects the data type supplied by a field for local, qualified and built-in references', async (): Promise<void> => {
  level.createDataType({ name: 'FirstType', baseType: 'String' });
  const selected: DataType = level.createDataType({ name: 'SelectedType', baseType: 'String' }).element;

  models.set(level.getModels());
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);

  fixture.componentRef.setInput('modelId', level.getModel().id);
  fixture.componentRef.setInput('typeRef', selected.id);
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  await fixture.whenStable();

  expect(host.querySelector('.editor-list-entry[aria-pressed=true]')?.textContent.trim()).toBe('SelectedType');

  fixture.componentRef.setInput('typeRef', `${level.getModel().id}:${selected.id}`);
  await fixture.whenStable();

  expect(host.querySelector<HTMLInputElement>('input[name=typeName]')?.value).toBe('SelectedType');

  fixture.componentRef.setInput('typeRef', 'String');
  await fixture.whenStable();

  expect(host.querySelector('.editor-list-entry[aria-pressed=true]')?.textContent.trim()).toBe('String');
  expect(host.querySelector('input[name=typeName]')?.matches(':disabled')).toBe(true);
  expect(host.querySelector('#data-type-name')?.getAttribute('aria-invalid')).not.toBe('true');

  fixture.componentRef.setInput('typeRef', `${RAMEN_MODEL.id}:${RAMEN_ELEMENT.UUID}`);
  await fixture.whenStable();

  expect(host.querySelector('.editor-list-entry[aria-pressed=true]')?.textContent.trim()).toBe('UUID');
});

it('shows reserved and duplicate names immediately at the editable field, without flagging built-ins', async (): Promise<void> => {
  const { fixture, type, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();

  await enter(fixture, '#data-type-name', 'String');

  expect(host.querySelector('#data-type-name')?.getAttribute('aria-invalid')).toBe('true');
  expect(host.querySelector('[role=alert]')?.textContent).toContain('reserved');
  expect(updateType).not.toHaveBeenCalled();
  expect(level.getDataType(type.id)?.name).toBe('EditorialStatus');

  fixture.componentRef.setInput('typeRef', 'String');
  await fixture.whenStable();

  expect(host.querySelector<HTMLInputElement>('#data-type-name')?.matches(':disabled')).toBe(true);
  expect(host.querySelector('#data-type-name')?.getAttribute('aria-invalid')).not.toBe('true');
  expect(host.querySelector('[role=alert]')).toBeNull();

  fixture.componentRef.setInput('typeRef', type.id);
  await fixture.whenStable();
  level.createDataType({ name: 'OtherCode', baseType: 'String' });
  refreshModels(level);
  await enter(fixture, '#data-type-name', 'OtherCode');

  expect(host.querySelector('[role=alert]')?.textContent).toContain('already used');
  expect(updateType).not.toHaveBeenCalled();
});

it('validates names with the Core Unicode and length rules and saves after correction', async (): Promise<void> => {
  const { fixture, type, host }: { fixture: ComponentFixture<DataTypesDialog>; type: DataType; host: HTMLElement } =
    await existingType();

  for (const name of ['Some code', '123Code', 'A'.repeat(41)]) {
    await enter(fixture, '#data-type-name', name);

    expect(host.querySelector('#data-type-name')?.getAttribute('aria-invalid')).toBe('true');
    expect(updateType).not.toHaveBeenCalled();
  }

  await enter(fixture, '#data-type-name', 'Édition_2');

  await vi.waitFor((): void => expect(level.getDataType(type.id)?.name).toBe('Édition_2'));
  expect(host.querySelector('[role=alert]')).toBeNull();
});

it('chooses a free initial name across model levels', async (): Promise<void> => {
  level.createDataType({ name: 'Unnamed', baseType: 'String' });
  const child: RamenModel = level.createNextLevel('Child');

  refreshModels(child);
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);

  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const add: HTMLButtonElement | null = host.querySelector(`[data-create-type-level="${child.getModel().id}"]`);

  if (!add) throw new Error('Missing create action');

  add.click();
  await fixture.whenStable();

  expect(createType).toHaveBeenCalledWith({ name: 'Unnamed2', baseType: 'String' }, child.getModel().id);
});

it('can repair a reserved name in an older model without crashing the dialog', async (): Promise<void> => {
  const type: DataType = level.createDataType({ name: 'String', baseType: 'String' }).element;

  expect(level.validate().valid).toBe(false);

  refreshModels(level);
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);

  fixture.componentRef.setInput('typeRef', type.id);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(host.querySelector('[role=alert]')?.textContent).toContain('reserved');

  await enter(fixture, '#data-type-name', 'RepairedText');

  await vi.waitFor((): void => expect(level.getDataType(type.id)?.name).toBe('RepairedText'));
  expect(level.validate().valid).toBe(true);
  expect(host.querySelector('[role=alert]')).toBeNull();
});
