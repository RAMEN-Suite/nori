import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DataTypes, type Attribute } from '@ramen-suite/core/model';
import { beforeEach, expect, it, vi } from 'vitest';
import { AnnotationPropertySharingService } from '../../../../../services/workspace/workflows/annotation-property-sharing.service';
import en from '../../../../../i18n/en.json';
import { FieldValidationError } from '../../../../../models/field-validation-error';
import { DialogService } from '../../../../../services/interaction/dialog.service';
import { ProjectService } from '../../../../../services/projects/project.service';
import { PropertyEditingService } from '../../../../../services/workspace/editing/property-editing.service';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { PropertyListComponent } from './property-list.component';
import { provideEnglishTranslations } from '../../../../../../testing/translations';

class PropertyListHarness extends PropertyListComponent {
  public async create(name: string): Promise<void> {
    this.newName.set(name);
    await this.createInline(false);
  }
  public creationMessage(): string | null {
    return this.creationError();
  }
  public creationName(): string {
    return this.newName();
  }
  public async rename(property: Attribute, name: string): Promise<void> {
    this.drafts.set({ [property.id]: name });
    await this.saveName(property);
  }
  public typeName(property: Attribute, name: string): void {
    this.changeName(property, name);
  }
  public typeNewName(name: string): void {
    this.changeNewName(name);
  }
  public updateField(): string | undefined {
    return this.error()?.field;
  }
  public draftName(property: Attribute): string {
    return this.name(property);
  }
  public async reviewNew(): Promise<void> {
    await this.createInline(false, true);
  }
  public async reviewName(property: Attribute): Promise<void> {
    await this.saveName(property, undefined, true);
  }
  public requestRemove(property: Attribute): void {
    this.requestAction(property, 'remove');
  }
  public updateMessage(): string | undefined {
    return this.error()?.message;
  }
}
const create: ReturnType<typeof vi.fn<(nodeId: string, input: unknown) => Promise<unknown>>> = vi.fn();
const update: ReturnType<typeof vi.fn<(nodeId: string, id: string, patch: unknown) => Promise<void>>> = vi.fn();
const report: ReturnType<typeof vi.fn> = vi.fn();
async function renameFromMock(nodeId: string, property: Attribute, name: string): Promise<boolean> {
  await update(nodeId, property.id, { name });
  return true;
}
async function createFromMock(nodeId: string, inputs: readonly unknown[]): Promise<readonly unknown[] | null> {
  const property: unknown = await create(nodeId, inputs[0]);
  return property === null ? null : [property];
}
beforeEach((): void => {
  vi.clearAllMocks();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AnnotationPropertySharingService,
        useValue: {
          nameError: (): null => null,
          rename: renameFromMock,
          create: createFromMock,
        },
      },
      provideEnglishTranslations(),
      { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
      { provide: DialogService, useValue: {} },
      { provide: PropertyEditingService, useValue: {} },
      { provide: ProjectService, useValue: { reportError: report } },
      {
        provide: WorkspaceService,
        useValue: {
          context: (): object => ({ projectId: 'project', modelId: 'model' }),
          isCurrent: (): boolean => true,
          store: { currentNodeId: (): string => 'node' },
          queries: {
            isNodeEditable: (): boolean => true,
            currentNode: (): null => null,
            inheritedAttributes: (): Map<string, never> => new Map<string, never>(),
          },
          actions: { createAttribute: create, updateAttribute: update },
        },
      },
    ],
  });
});
it.each([new Error('Model validation rejected text.'), new FieldValidationError('name', 'Name is already used.')])(
  'keeps creation failures visible at the draft instead of sending them to hidden global feedback: %s',
  async (failure: Error): Promise<void> => {
    create.mockRejectedValueOnce(failure);
    const list: PropertyListHarness = TestBed.runInInjectionContext(() => new PropertyListHarness());
    await list.create('text');
    expect(create).toHaveBeenCalledTimes(1);
    expect(list.creationMessage()).toBe(failure.message);
    expect(list.creationName()).toBe('text');
    expect(report).not.toHaveBeenCalled();
  },
);
it('also keeps a generic update failure on the existing property row', async (): Promise<void> => {
  update.mockRejectedValueOnce(new Error('Property update rejected by model.'));
  const list: PropertyListHarness = TestBed.runInInjectionContext(() => new PropertyListHarness());
  await list.rename(
    { id: 'property', name: 'title', typeId: DataTypes.String, bounds: { lowerBound: 0, upperBound: 1 } },
    'text',
  );
  expect(update).toHaveBeenCalledTimes(1);
  expect(list.updateMessage()).toBe('Property update rejected by model.');
  expect(list.updateField()).toBe('name');
  expect(report).not.toHaveBeenCalled();
});

it('allows deleting the property that has an invalid rename draft', async (): Promise<void> => {
  update.mockRejectedValueOnce(new Error('Invalid name.'));
  const property: Attribute = {
    id: 'property',
    name: 'title',
    typeId: DataTypes.String,
    bounds: { lowerBound: 0, upperBound: 1 },
  };
  const list: PropertyListHarness = TestBed.runInInjectionContext(() => new PropertyListHarness());
  const removed: ReturnType<typeof vi.fn<(property: Attribute) => void>> = vi.fn();
  list.remove.subscribe(removed);
  await list.rename(property, 'text');
  expect(list.updateMessage()).toBe('Invalid name.');
  expect(list.updateField()).toBe('name');
  list.requestRemove(property);
  await vi.waitFor(() => expect(removed).toHaveBeenCalledExactlyOnceWith(property));
  expect(list.updateMessage()).toBeUndefined();
  expect(list.canLeave()).toBe(true);
});

it('shows duplicate and empty names immediately while typing, without attempting to save', (): void => {
  const workspace: WorkspaceService = TestBed.inject(WorkspaceService);
  const existing: Attribute = { id: 'other', name: 'taken', typeId: DataTypes.String, bounds: { lowerBound: 0, upperBound: 1 } };
  Object.assign(workspace.queries, { currentNode: (): object => ({ attributes: [existing] }) });
  const list: PropertyListHarness = TestBed.runInInjectionContext(() => new PropertyListHarness());
  const property: Attribute = { ...existing, id: 'property', name: 'title' };
  list.typeName(property, 'taken');
  expect(list.updateMessage()).toBe(en.editor.propertyNameTaken);
  expect(list.updateField()).toBe('name');
  list.typeName(property, '');
  expect(list.updateMessage()).toBe(en.editor.propertyNameRequired);
  list.typeName(property, 'different');
  expect(list.updateMessage()).toBeUndefined();
  expect(update).not.toHaveBeenCalled();
});
it('shows a duplicate new property name immediately and clears it when corrected', (): void => {
  const workspace: WorkspaceService = TestBed.inject(WorkspaceService);
  Object.assign(workspace.queries, {
    inheritedAttributes: (): Map<string, object[]> => new Map([['base', [{ attribute: { id: 'base-property', name: 'uuid' } }]]]),
  });
  const list: PropertyListHarness = TestBed.runInInjectionContext(() => new PropertyListHarness());
  list.typeNewName('uuid');
  expect(list.creationMessage()).toBe(en.editor.propertyNameTaken);
  list.typeNewName('identifier');
  expect(list.creationMessage()).toBeNull();
  expect(create).not.toHaveBeenCalled();
});

it('shows a confirmable shape conflict while typing but still opens the replacement workflow', async (): Promise<void> => {
  const sharing: AnnotationPropertySharingService = TestBed.inject(AnnotationPropertySharingService);
  Object.assign(sharing, {
    nameError: (_nodeId: string, _input: unknown, allowReplacement: boolean): string | null =>
      allowReplacement ? null : 'Review the shape replacement.',
  });
  create.mockResolvedValueOnce(null);
  const list: PropertyListHarness = TestBed.runInInjectionContext(() => new PropertyListHarness());
  list.typeNewName('text');
  expect(list.creationMessage()).toBe('Review the shape replacement.');
  await list.create('text');
  expect(create).not.toHaveBeenCalled();
  await list.reviewNew();
  expect(create).toHaveBeenCalledTimes(1);
  expect(list.creationName()).toBe('text');
  expect(list.creationMessage()).toBe('Review the shape replacement.');
});
it('keeps the rename draft and its conflict when replacement confirmation is cancelled', async (): Promise<void> => {
  const sharing: AnnotationPropertySharingService = TestBed.inject(AnnotationPropertySharingService);
  Object.assign(sharing, {
    rename: (): Promise<boolean> => Promise.resolve(false),
    nameError: (_nodeId: string, _input: unknown, allowReplacement: boolean): string | null =>
      allowReplacement ? null : 'Review the shape replacement.',
  });
  const list: PropertyListHarness = TestBed.runInInjectionContext(() => new PropertyListHarness());
  const property: Attribute = {
    id: 'property',
    name: 'value',
    typeId: DataTypes.String,
    bounds: { lowerBound: 0, upperBound: 1 },
  };
  list.typeName(property, 'text');
  expect(list.updateMessage()).toBe('Review the shape replacement.');
  await list.reviewName(property);
  expect(list.draftName(property)).toBe('text');
  expect(list.updateMessage()).toBe('Review the shape replacement.');
  expect(property.name).toBe('value');
  expect(update).not.toHaveBeenCalled();
});

it('counts supplementary Unicode letters as single characters when validating property drafts', (): void => {
  const list: PropertyListHarness = TestBed.runInInjectionContext(() => new PropertyListHarness());
  const name: string = '𐐨'.repeat(40);
  expect(name.length).toBe(80);
  list.typeNewName(name);
  expect(list.creationMessage()).toBeNull();
  expect(list.creationName()).toBe(name);
  list.typeNewName(name + 'a');
  expect(list.creationMessage()).toBe(en.editor.propertyNameTooLong.replace('{{maximum}}', '40'));
});
