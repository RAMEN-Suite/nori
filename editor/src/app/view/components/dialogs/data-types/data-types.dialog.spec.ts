import { signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { DataTypes, type CreateDataTypeInput, type DataType, type DataTypeSuggestion, type Model } from '@ramen-suite/core/model';
import { RamenModel } from '@ramen-suite/core/ramen';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TranslationLoader } from '../../../../i18n/translation-loader';
import en from '../../../../i18n/en.json';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';
import { ApplicationState } from '../../../../states/application.state';
import { DataTypesDialog } from './data-types.dialog';

let level: RamenModel;
let models: WritableSignal<readonly Model[]>;
let suggestions: WritableSignal<readonly DataTypeSuggestion[]>;
const createType: ReturnType<typeof vi.fn<(input: CreateDataTypeInput, modelId?: string) => Promise<DataType>>> =
  vi.fn<(input: CreateDataTypeInput, modelId?: string) => Promise<DataType>>();
const updateType: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>();

afterEach((): void => {
  vi.unstubAllGlobals();
});

beforeEach((): void => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      public readonly observe: ReturnType<typeof vi.fn> = vi.fn();
      public readonly unobserve: ReturnType<typeof vi.fn> = vi.fn();
      public readonly disconnect: ReturnType<typeof vi.fn> = vi.fn();
    },
  );
  level = RamenModel.create('Edition');
  models = signal(level.getModels());
  suggestions = signal(level.suggestDataTypes());
  createType.mockReset().mockImplementation((input: CreateDataTypeInput, modelId?: string): Promise<DataType> => {
    const target: RamenModel = modelId ? TestBed.inject(WorkspaceService).store.getDraft(modelId) : level;
    const created: DataType = target.createDataType(input).element;
    models.set(target.getModels());
    suggestions.set(level.suggestDataTypes());
    return Promise.resolve(created);
  });
  updateType.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      { provide: ApplicationState, useValue: { isMotionEnabled: signal(false) } },
      provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader }),
      {
        provide: WorkspaceService,
        useValue: {
          context: (): { projectId: string; modelId: string } => ({ projectId: 'project', modelId: level.getModel().id }),
          isCurrent: (): boolean => true,
          store: { currentModel: (): Model => level.getModel(), models },
          queries: { isEditable: (): boolean => true, dataTypeSuggestions: suggestions },
          actions: { createDataType: createType, updateDataType: updateType },
        },
      },
    ],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
});

it('creates a type on submit and opens it without saving again', async (): Promise<void> => {
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const button: (text: string) => HTMLButtonElement | undefined = (text: string): HTMLButtonElement | undefined =>
    [...host.querySelectorAll('button')].find((item: HTMLButtonElement): boolean => item.textContent.trim() === text);
  button('Create data type')?.click();
  await fixture.whenStable();
  const name: HTMLInputElement | null = host.querySelector('input[name=typeName]');
  if (!name) throw new Error('Missing type name input.');
  name.value = 'EditorialStatus';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  await fixture.whenStable();
  button('Save')?.click();
  await fixture.whenStable();
  expect(createType).toHaveBeenCalledWith(expect.objectContaining({ name: 'EditorialStatus', baseType: DataTypes.String }));
  button('EditorialStatusString')?.click();
  await fixture.whenStable();
  expect(host.querySelector<HTMLInputElement>('input[name=typeName]')?.value).toBe('EditorialStatus');
  expect(updateType).not.toHaveBeenCalled();
  expect(button('Create data type')).toBeDefined();
  expect(updateType).not.toHaveBeenCalled();
});

it('shows imported types without allowing edits', async (): Promise<void> => {
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  [...host.querySelectorAll('button')]
    .find((button: HTMLButtonElement): boolean => button.textContent.trim() === 'UUIDString')
    ?.click();
  await fixture.whenStable();
  expect(host.querySelector('fieldset')?.disabled).toBe(true);
  expect(host.querySelector<HTMLTextAreaElement>('#data-type-description')?.value).toContain('A universally unique identifier');
  expect(host.querySelector('button[type=submit]')).toBeNull();
});

it('uses the requested level for suggestions and saving while another level stays active', async (): Promise<void> => {
  const target: RamenModel = level.createNextLevel('Specialised edition');
  target.createDataType({ name: 'EditionCode', baseType: 'String' });
  models.set(target.getModels());
  const workspace: WorkspaceService = TestBed.inject(WorkspaceService);
  Object.assign(workspace.store, { getDraft: (id: string): RamenModel => (id === target.getModel().id ? target : level) });
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);
  fixture.componentRef.setInput('modelId', target.getModel().id);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const button: (text: string) => HTMLButtonElement | undefined = (text: string): HTMLButtonElement | undefined =>
    [...host.querySelectorAll('button')].find((item: HTMLButtonElement): boolean => item.textContent.trim() === text);
  expect(button('EditionCodeString')).toBeDefined();
  button('Create data type')?.click();
  await fixture.whenStable();
  const name: HTMLInputElement | null = host.querySelector('input[name=typeName]');
  if (!name) throw new Error('Missing type name input.');
  name.value = 'Shelfmark';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  await fixture.whenStable();
  button('Save')?.click();
  await fixture.whenStable();
  expect(createType).toHaveBeenCalledWith(expect.objectContaining({ name: 'Shelfmark' }), target.getModel().id);
  expect(workspace.store.currentModel()?.id).toBe(level.getModel().id);
});

it('keeps the categories visible while switching the editor between data types', async (): Promise<void> => {
  level.createDataType({ name: 'EditorialStatus', baseType: 'String' });
  models.set(level.getModels());
  suggestions.set(level.suggestDataTypes());
  const fixture: ComponentFixture<DataTypesDialog> = TestBed.createComponent(DataTypesDialog);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const categoryCount: number = host.querySelectorAll('.data-types-group').length;
  expect(host.querySelector<HTMLInputElement>('input[name=typeName]')?.value).toBe('EditorialStatus');
  const uuid: HTMLButtonElement | undefined = [...host.querySelectorAll<HTMLButtonElement>('.data-types-list button')].find(
    (button: HTMLButtonElement): boolean => button.textContent.trim() === 'UUIDString',
  );
  uuid?.click();
  await fixture.whenStable();
  expect(host.querySelectorAll('.data-types-group')).toHaveLength(categoryCount);
  expect(host.querySelector('.data-types-sidebar')?.textContent).toContain('EditorialStatus');
  expect(host.querySelector<HTMLInputElement>('input[name=typeName]')?.value).toBe('UUID');
  expect(host.querySelector('fieldset')?.disabled).toBe(true);
});
