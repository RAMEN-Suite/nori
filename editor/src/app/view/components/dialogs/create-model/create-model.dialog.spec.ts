import { computed, signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import type { Model } from '@ramen-suite/core/model';
import { RamenModel } from '@ramen-suite/core/ramen';
import { beforeEach, expect, it, vi } from 'vitest';
import type { ModelRecord } from '../../../../models/model-record';
import { TranslationLoader } from '../../../../i18n/translation-loader';
import en from '../../../../i18n/en.json';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { NavigationService } from '../../../../services/interaction/navigation.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';
import type { CreateLevelInput } from '../../../../services/workspace/model/workspace-actions.service';
import { CreateModelDialog } from './create-model.dialog';

const updateLevel: ReturnType<typeof vi.fn<(index: number, input: CreateLevelInput) => Promise<void>>> = vi.fn();
const createLevel: ReturnType<typeof vi.fn<(input: CreateLevelInput) => Promise<number>>> = vi.fn();
const navigate: ReturnType<typeof vi.fn<(index: number) => Promise<void>>> = vi.fn();
const selectedProjectId: WritableSignal<string> = signal('project');
let records: WritableSignal<ReadonlyMap<number, ModelRecord>>;
let fixture: ComponentFixture<CreateModelDialog>;
let host: HTMLElement;

beforeEach((): void => {
  const gmodel: Model = RamenModel.create({ name: 'Edition', version: '1.0.0', uri: 'https://example.com/' }).getModel();
  const record: ModelRecord = {
    projectId: 'project',
    modelId: gmodel.id,
    name: 'Edition',
    levelIndex: 1,
    gmodel,
    createdAt: '',
    updatedAt: '',
    revision: 1,
  };
  records = signal(new Map([[1, record]]));
  selectedProjectId.set('project');
  updateLevel.mockReset().mockImplementation((_index: number, input: CreateLevelInput): Promise<void> => {
    records.set(new Map([[1, { ...record, name: input.name, gmodel: { ...gmodel, name: input.name } }]]));
    return Promise.resolve();
  });
  createLevel.mockReset().mockResolvedValue(2);
  navigate.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader }),
      {
        provide: ProjectService,
        useValue: { recordsByLevelIndex: computed(() => records()), selectedProjectId, reportError: vi.fn() },
      },
      {
        provide: WorkspaceService,
        useValue: { store: { getCreationParent: (): null => null }, actions: { updateLevel, createLevel } },
      },
      { provide: NavigationService, useValue: { navigateToLevel: navigate } },
    ],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
});

it('saves edits without buttons and keeps the draft when persisted records refresh', async (): Promise<void> => {
  await open(1);
  expect(host.querySelector('footer')).toBeNull();
  expect(updateLevel).not.toHaveBeenCalled();
  fill('#level-name', 'Updated edition');
  await vi.waitFor((): void => expect(updateLevel).toHaveBeenCalledTimes(1));
  fill('#level-description', 'New description');
  await vi.waitFor((): void =>
    expect(updateLevel).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({
        name: 'Updated edition',
        description: 'New description',
      }),
    ),
  );
  expect(host.querySelector<HTMLInputElement>('#level-name')?.value).toBe('Updated edition');
  expect(TestBed.inject(DialogService).current()?.component).toBe(CreateModelDialog);
});

it('keeps invalid versions and URIs out of the saved model', async (): Promise<void> => {
  await open(1);
  fill('#level-version', '1.');
  fill('#level-uri', 'not a uri');
  await fixture.whenStable();
  expect(updateLevel).not.toHaveBeenCalled();
  fill('#level-version', '2.0.0');
  await fixture.whenStable();
  expect(updateLevel).not.toHaveBeenCalled();
  fill('#level-uri', 'urn:edition:test');
  await vi.waitFor((): void =>
    expect(updateLevel).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({
        version: '2.0.0',
        uri: 'urn:edition:test',
      }),
    ),
  );
});

it('does not apply a queued edit to another project after a project switch', async (): Promise<void> => {
  await open(1);
  let finish: () => void = (): void => undefined;
  updateLevel.mockImplementationOnce(
    (): Promise<void> =>
      new Promise<void>((resolve): void => {
        finish = resolve;
      }),
  );
  fill('#level-name', 'First name');
  await vi.waitFor((): void => expect(updateLevel).toHaveBeenCalledTimes(1));
  fill('#level-name', 'Queued name');
  selectedProjectId.set('another-project');
  fixture.destroy();
  finish();
  await Promise.resolve();
  await Promise.resolve();
  expect(updateLevel).toHaveBeenCalledTimes(1);
});

it('creates new levels only after an explicit submit', async (): Promise<void> => {
  await open();
  expect(host.querySelector('footer')).not.toBeNull();
  fill('#level-name', 'New level');
  await fixture.whenStable();
  expect(createLevel).not.toHaveBeenCalled();
  expect(updateLevel).not.toHaveBeenCalled();
  host.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor((): void => expect(createLevel).toHaveBeenCalledTimes(1));
  expect(navigate).toHaveBeenCalledWith(2);
});

async function open(levelIndex?: number): Promise<void> {
  fixture = TestBed.createComponent(CreateModelDialog);
  if (levelIndex !== undefined) fixture.componentRef.setInput('currentLevelIndex', levelIndex);
  TestBed.inject(DialogService).open(CreateModelDialog);
  await fixture.whenStable();
  host = fixture.nativeElement as HTMLElement;
}

function fill(selector: string, value: string): void {
  const input: HTMLInputElement | HTMLTextAreaElement | null = host.querySelector(selector);
  if (!input) throw new Error('Missing input: ' + selector);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
