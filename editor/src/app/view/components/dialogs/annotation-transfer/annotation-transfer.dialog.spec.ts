import { BreakpointObserver } from '@angular/cdk/layout';
import { of } from 'rxjs';
import { Component, signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { DataTypes, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type AnnotationShape, type RamenFile } from '@ramen-suite/core/ramen';
import { afterEach, beforeEach, expect, it, vi, type MockInstance } from 'vitest';

import { deferred, type Deferred } from '../../../../../testing/deferred';
import { fixtureHost, requireElement, stubResizeObserver, typeInto } from '../../../../../testing/dom';
import { createTestWorkspace } from '../../../../../testing/workspace';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { ExportService } from '../../../../services/persistence/export.service';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';
import { type AnnotationDefinitions } from '../../../../utils/annotations/definitions';
import { readAnnotationFile } from '../../../../utils/annotations/file';
import { applyAnnotationImport } from '../../../../utils/annotations/import';
import { AnnotationTransferDialog } from './annotation-transfer.dialog';
import { DialogHostComponent } from '../../shell/dialog-host/dialog-host.component';
import { ApplicationState } from '../../../../states/application.state';

@Component({
  imports: [AnnotationTransferDialog],
  template: '<nori-annotation-transfer-dialog [nodeId]="nodeId()" [mode]="mode()" />',
})
class TransferHost {
  public readonly nodeId: WritableSignal<string> = signal('');
  public readonly mode: WritableSignal<'import' | 'export'> = signal('export');
}

let workspace: WorkspaceService;
let owner: Node;
let shape: AnnotationShape;

function stubNativeDialog(): void {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement): void {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function (this: HTMLDialogElement): void {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    },
  });
}

beforeEach((): void => {
  stubResizeObserver();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn<() => void>() });
  stubNativeDialog();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ApplicationState,
        useValue: { isMotionEnabled: signal(false) } satisfies Pick<ApplicationState, 'isMotionEnabled'>,
      },
      {
        provide: BreakpointObserver,
        useValue: {
          observe: (): ReturnType<BreakpointObserver['observe']> => of({ matches: false, breakpoints: {} }),
        } satisfies Pick<BreakpointObserver, 'observe'>,
      },
    ],
  });
  createTestWorkspace();
  workspace = TestBed.inject(WorkspaceService);
  owner = workspace.store.getDraft().createNode({ name: 'Annotation', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  shape = workspace.store.getDraft().createAnnotationShape({
    node: owner,
    type: 'sent',
    properties: [{ name: 'date', typeId: DataTypes.String }],
    relations: [],
  }).element;
  workspace.store.getDraft().createAnnotationShape({ node: owner, type: 'paragraph', relations: [] });
  workspace.store.notifyChange();
  workspace.store.setCurrentNodeId(owner.id);
  vi.spyOn(TestBed.inject(DialogService), 'closeAndWait').mockResolvedValue(true);
});

afterEach((): void => {
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function button(host: ParentNode, name: string): HTMLButtonElement {
  const match: HTMLButtonElement | undefined = [...host.querySelectorAll<HTMLButtonElement>('button')].find(
    (entry: HTMLButtonElement): boolean => (entry.getAttribute('aria-label') ?? entry.textContent.trim()) === name,
  );

  if (!match) throw new Error('Missing button: ' + name);

  return match;
}

function vocabulary(): RamenFile {
  const draft: RamenModel = RamenModel.create('Vocabulary');
  const definitions: AnnotationDefinitions = {
    dataTypes: [],
    annotations: [
      {
        type: 'sent',
        description: 'Imported sending action.',
        properties: [{ name: 'note', type: 'String', bounds: { lowerBound: 0, upperBound: 1 } }],
      },
      { type: 'review', properties: [] },
    ],
  };

  for (const annotation of definitions.annotations) applyAnnotationImport(draft, RAMEN_ELEMENT.ANNOTATION, annotation, []);

  return draft.export();
}

async function create(mode: 'import' | 'export', nodeId: string = owner.id): Promise<ComponentFixture<TransferHost>> {
  const fixture: ComponentFixture<TransferHost> = TestBed.createComponent(TransferHost);

  fixture.componentInstance.nodeId.set(nodeId);
  fixture.componentInstance.mode.set(mode);
  await fixture.whenStable();

  return fixture;
}

async function load(fixture: ComponentFixture<unknown>, contents: unknown): Promise<void> {
  const input: HTMLInputElement = requireElement(fixtureHost(fixture), 'input[type=file]', HTMLInputElement);
  const file: File = new File([], 'annotations.json', { type: 'application/json' });

  Object.defineProperty(file, 'text', { value: (): Promise<string> => Promise.resolve(JSON.stringify(contents)) });
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await fixture.whenStable();
}

it('keeps export selection while filtering and exports exactly the selected definitions', async (): Promise<void> => {
  const fixture: ComponentFixture<TransferHost> = await create('export');
  const host: HTMLElement = fixtureHost(fixture);
  const save: MockInstance<ExportService['exportJSON']> = vi
    .spyOn(TestBed.inject(ExportService), 'exportJSON')
    .mockResolvedValue(false);

  expect(host.querySelectorAll('[aria-pressed=true]')).toHaveLength(2);
  button(host, 'Deselect all').click();
  await fixture.whenStable();

  expect(button(host, 'Export annotations').getAttribute('aria-disabled')).toBe('true');
  button(host, 'Select all').click();
  button(host, 'Select paragraph').click();
  typeInto(host, 'input[type=search]', 'no match');
  await fixture.whenStable();

  expect(host.textContent).toContain('No matching annotations.');
  typeInto(host, 'input[type=search]', 'sent');
  await fixture.whenStable();

  expect(button(host, 'Select sent').getAttribute('aria-pressed')).toBe('true');
  button(host, 'Export annotations').click();
  await fixture.whenStable();

  expect(save).toHaveBeenCalledOnce();
  expect(
    readAnnotationFile(save.mock.calls[0]?.[0]).annotations.map(
      (item: AnnotationDefinitions['annotations'][number]): string => item.type,
    ),
  ).toEqual(['sent']);
});

it('sorts imported types, selects additions and replacements, and explains replacement beside the row', async (): Promise<void> => {
  const fixture: ComponentFixture<TransferHost> = await create('import');
  const host: HTMLElement = fixtureHost(fixture);

  await load(fixture, vocabulary());

  expect(
    [...host.querySelectorAll('button[aria-pressed]')].map((entry: Element): string | null => entry.getAttribute('aria-label')),
  ).toEqual(['Add review', 'Replace sent']);
  expect(button(host, 'Add review').getAttribute('aria-pressed')).toBe('true');
  expect(button(host, 'Replace sent').getAttribute('aria-pressed')).toBe('true');
  expect(button(host, 'Replace sent').textContent).toContain('Existing annotation will be replaced.');

  button(host, 'Replace sent').click();
  await fixture.whenStable();

  expect(button(host, 'Import annotations').getAttribute('aria-disabled')).not.toBe('true');
  expect(button(host, 'Replace sent').getAttribute('aria-pressed')).toBe('false');
});

it('keeps the original definition when a replacement is deselected', async (): Promise<void> => {
  const fixture: ComponentFixture<TransferHost> = await create('import');
  const host: HTMLElement = fixtureHost(fixture);

  await load(fixture, vocabulary());
  button(host, 'Replace sent').click();
  await fixture.whenStable();
  button(host, 'Import annotations').click();
  await fixture.whenStable();

  expect(
    workspace.store
      .getDraft()
      .getAnnotationShapes()
      .find((entry: AnnotationShape): boolean => entry.id === shape.id)?.properties[0]?.name,
  ).toBe('date');
  expect(
    workspace.store
      .getDraft()
      .getAnnotationShapes()
      .some((entry: AnnotationShape): boolean => entry.type === 'review'),
  ).toBe(true);
  await vi.waitFor((): void => expect(TestBed.inject(DialogService).closeAndWait).toHaveBeenCalledOnce());
});

it('accepts a valid file after an invalid upload and retains selection when the picker is cancelled', async (): Promise<void> => {
  const fixture: ComponentFixture<TransferHost> = await create('import');
  const host: HTMLElement = fixtureHost(fixture);

  await load(fixture, { foreign: true });

  expect(requireElement(host, '[role=alert]', HTMLElement).textContent).toContain('does not contain supported annotations');
  await load(fixture, vocabulary());
  button(host, 'Replace sent').click();
  requireElement(host, 'input[type=file]', HTMLInputElement).dispatchEvent(new Event('cancel', { bubbles: true }));
  await fixture.whenStable();

  expect(host.querySelector('[role=alert]')).toBeNull();
  expect(button(host, 'Replace sent').getAttribute('aria-pressed')).toBe('false');
  expect(button(host, 'Add review').getAttribute('aria-pressed')).toBe('true');
});

it('keeps the export open after cancellation and closes only after a successful save', async (): Promise<void> => {
  const fixture: ComponentFixture<TransferHost> = await create('export');
  const host: HTMLElement = fixtureHost(fixture);
  const save: MockInstance<ExportService['exportJSON']> = vi
    .spyOn(TestBed.inject(ExportService), 'exportJSON')
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true);
  const dialogs: DialogService = TestBed.inject(DialogService);

  button(host, 'Export annotations').click();
  await fixture.whenStable();

  expect(dialogs.closeAndWait).not.toHaveBeenCalled();
  expect(button(host, 'Export annotations').getAttribute('aria-disabled')).not.toBe('true');
  button(host, 'Export annotations').click();
  await fixture.whenStable();

  expect(save).toHaveBeenCalledTimes(2);
  expect(dialogs.closeAndWait).toHaveBeenCalledOnce();
});

it('locks all actions during import and advances the current row only after each completed write', async (): Promise<void> => {
  const fixture: ComponentFixture<TransferHost> = await create('import');
  const host: HTMLElement = fixtureHost(fixture);
  let finish: (value: AnnotationShape) => void = (): void => {
    throw new Error('No import pending');
  };
  const write: MockInstance<typeof workspace.actions.importAnnotationDefinition> = vi
    .spyOn(workspace.actions, 'importAnnotationDefinition')
    .mockImplementation(
      (): Promise<AnnotationShape> =>
        new Promise((resolve: (value: AnnotationShape) => void): void => {
          finish = resolve;
        }),
    );

  await load(fixture, vocabulary());
  typeInto(host, 'input[type=search]', 'review');
  await fixture.whenStable();

  button(host, 'Import & replace').click();
  await vi.waitFor((): void => {
    fixture.detectChanges();
    expect(write).toHaveBeenCalledTimes(1);
  });

  expect(button(host, 'Add review').getAttribute('aria-current')).toBe('step');
  expect(button(host, 'Replace sent').getAttribute('aria-disabled')).toBe('true');
  expect(requireElement(host, 'input[type=search]', HTMLInputElement).disabled).toBe(true);
  expect(button(host, 'Deselect all').getAttribute('aria-disabled')).toBe('true');
  finish(shape);
  await vi.waitFor((): void => {
    fixture.detectChanges();
    expect(write).toHaveBeenCalledTimes(2);
  });

  expect(button(host, 'Replace sent').getAttribute('aria-current')).toBe('step');
  expect(TestBed.inject(DialogService).closeAndWait).not.toHaveBeenCalled();
  finish(shape);
  await fixture.whenStable();

  await vi.waitFor((): void => expect(TestBed.inject(DialogService).closeAndWait).toHaveBeenCalledOnce());
});

it('keeps failed imports selected and allows retry without closing the dialog', async (): Promise<void> => {
  const dialogs: DialogService = TestBed.inject(DialogService);

  dialogs.open(AnnotationTransferDialog, { header: 'Import annotations', inputValues: { nodeId: owner.id, mode: 'import' } });
  const fixture: ComponentFixture<DialogHostComponent> = TestBed.createComponent(DialogHostComponent);

  await fixture.whenStable();
  const host: HTMLElement = fixtureHost(fixture);
  const failure: Deferred<AnnotationShape> = deferred<AnnotationShape>();
  const write: MockInstance<typeof workspace.actions.importAnnotationDefinition> = vi
    .spyOn(workspace.actions, 'importAnnotationDefinition')
    .mockReturnValueOnce(failure.promise);

  await load(fixture, vocabulary());
  button(host, 'Import & replace').click();
  await vi.waitFor((): void => {
    fixture.detectChanges();
    expect(write).toHaveBeenCalledOnce();
  });

  expect(dialogs.isPending()).toBe(true);
  failure.reject(new Error('Storage failed'));
  await vi.waitFor((): void => {
    fixture.detectChanges();
    expect(requireElement(host, '[role=alert]', HTMLElement).textContent).toContain('Storage failed');
  });

  expect(button(host, 'Add review').getAttribute('aria-pressed')).toBe('true');
  expect(button(host, 'Replace sent').getAttribute('aria-pressed')).toBe('true');
  expect(dialogs.closeAndWait).not.toHaveBeenCalled();
  write.mockResolvedValue(shape);
  button(host, 'Import & replace').click();
  await vi.waitFor((): void => expect(dialogs.closeAndWait).toHaveBeenCalledOnce());

  expect(host.querySelector('[role=alert]')).toBeNull();
});

it('includes inherited and local definitions in the selected export', async (): Promise<void> => {
  const draft: ReturnType<typeof workspace.store.getDraft> = workspace.store.getDraft();
  const child: Node = draft.createNode({ name: 'SpecificNote', refines: owner }).element;

  draft.createAnnotationShape({ node: child, type: 'local', relations: [] });
  workspace.store.notifyChange();
  workspace.store.setCurrentNodeId(child.id);
  const save: MockInstance<ExportService['exportJSON']> = vi
    .spyOn(TestBed.inject(ExportService), 'exportJSON')
    .mockResolvedValue(true);
  const fixture: ComponentFixture<TransferHost> = await create('export', child.id);
  const host: HTMLElement = fixtureHost(fixture);

  expect(host.querySelectorAll('[aria-pressed=true]')).toHaveLength(3);
  button(host, 'Export annotations').click();
  await fixture.whenStable();

  expect(save).toHaveBeenCalledOnce();
  expect(
    readAnnotationFile(save.mock.calls[0]?.[0])
      .annotations.map((item: AnnotationDefinitions['annotations'][number]): string => item.type)
      .sort(),
  ).toEqual(['local', 'paragraph', 'sent']);
});
