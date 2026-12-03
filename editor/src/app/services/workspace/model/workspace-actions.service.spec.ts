import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, ReplaySubject, Subject } from 'rxjs';

import { TranslocoService } from '@jsverse/transloco';
import {
  DataTypes,
  ModelRef,
  type Attribute,
  type AttributeInput,
  type DataType,
  type DataTypeSuggestion,
  type Constraint,
  type Model,
  type Node,
  type Relation,
  type Classifier,
  type Diagnostic,
} from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type AnnotationShape } from '@ramen-suite/core/ramen';
import { beforeEach, expect, it, vi, type MockInstance } from 'vitest';

import { planAnnotationPropertySharing, type SharedAnnotationProperty } from '../../../utils/annotations/property-sharing';
import { type ModelRecord } from '../../../models/model-record';
import { WorkspaceStore } from '../../../states/workspace.store';
import { InteractionStateService } from '../../interaction/interaction-state.service';
import { NavigationService } from '../../interaction/navigation.service';
import { ProjectService } from '../../projects/project.service';
import { ModelHistoryService } from './model-history.service';
import { WorkspaceActionsService } from './workspace-actions.service';
import { EMPTY_VALUE_RULES, writeValueRules } from '../../../utils/value-rules';

const projectId: WritableSignal<string | null> = signal('project');
const projectSelectionChanges: Subject<string> = new Subject();
const navigate: ReturnType<typeof vi.fn<() => Promise<boolean>>> = vi.fn<() => Promise<boolean>>();
const saveModels: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>();

beforeEach((): void => {
  const models: readonly Model[] = RamenModel.create('Test workspace').getModels();
  const records: WritableSignal<ModelRecord[]> = signal(
    models.map((model: Model, levelIndex: number): ModelRecord => ({
      projectId: 'project',
      modelId: model.id,
      gmodel: model,
      name: model.name,
      levelIndex,
      revision: 1,
      createdAt: '',
      updatedAt: '',
    })),
  );

  projectId.set('project');
  navigate.mockReset().mockResolvedValue(true);
  saveModels.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ProjectService,
        useValue: {
          loadedProjectId: projectId,
          selectedProjectId: projectId,
          projectSelectionChanges$: projectSelectionChanges,
          records,
          saveModels,
          recordsByLevelIndex: (): Map<number, ModelRecord> =>
            new Map(records().map((record: ModelRecord): [number, ModelRecord] => [record.levelIndex, record])),
          recordsByModelId: (): Map<string, ModelRecord> =>
            new Map(records().map((record: ModelRecord): [string, ModelRecord] => [record.gmodel.id, record])),
        },
      },
      { provide: NavigationService, useValue: { navigateToLocation: navigate } },
      { provide: TranslocoService, useValue: { translate: (key: string): string => key } },
    ],
  });
  TestBed.inject(WorkspaceStore);
  TestBed.tick();
});

it('undoes and redoes a cascaded deletion as one command', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const text: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  draft.createAttribute(note, { name: 'source', typeId: DataTypes.String });
  draft.hasAnnotation(text, note);
  draft.createAnnotationShape({ node: note, type: 'p' });
  store.notifyChange();
  const before: readonly Model[] = store.getModels();

  await actions.removeNode(note.id, true);
  const after: readonly Model[] = store.getModels();

  expect(store.getDraft().getNode(note.id)).toBeUndefined();

  await actions.undo();

  expect(store.getModels()).toEqual(before);
  expect(TestBed.inject(ModelHistoryService).canUndo()).toBe(false);

  await actions.redo();

  expect(store.getModels()).toEqual(after);
});

it('restores the model after a failed save and leaves the command out of history', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const before: readonly Model[] = store.getModels();

  saveModels.mockRejectedValueOnce(new Error('Save failed'));

  await expect(actions.createNode({ name: 'Person', baseNodeId: RAMEN_ELEMENT.ENTITY })).rejects.toThrow('Save failed');
  expect(store.getModels()).toEqual(before);
  expect(TestBed.inject(ModelHistoryService).canUndo()).toBe(false);
});

it('keeps a failed undo retryable and restores the live model until retry succeeds', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);
  const node: Node = await actions.createNode({ name: 'Person', baseNodeId: RAMEN_ELEMENT.ENTITY });

  saveModels.mockRejectedValueOnce(new Error('Save failed'));

  await expect(actions.undo()).rejects.toThrow('Save failed');
  expect(store.getDraft().getNode(node.id)).toBeDefined();
  expect(history.canUndo()).toBe(true);
  expect(history.canRedo()).toBe(false);

  await actions.undo();

  expect(store.getDraft().getNode(node.id)).toBeUndefined();
  expect(history.canRedo()).toBe(true);
});

it('keeps only the fifty most recent changes', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const node: Node = await actions.createNode({ name: 'Person', baseNodeId: RAMEN_ELEMENT.ENTITY });

  for (let index: number = 0; index < 51; index++) await actions.updateNode(node.id, { name: `Name${index}` });

  for (let index: number = 0; index < 50; index++) await actions.undo();

  expect(store.getDraft().getNode(node.id)?.name).toBe('Name0');
  expect(TestBed.inject(ModelHistoryService).canUndo()).toBe(false);
});

it('does not carry undo history or selection across a project switch during a save', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);

  await actions.createNode({ name: 'Person', baseNodeId: RAMEN_ELEMENT.ENTITY });
  const save: Subject<void> = new Subject();
  const saving: ReplaySubject<void> = new ReplaySubject(1);

  saveModels.mockImplementationOnce((): Promise<void> => {
    saving.next();

    return firstValueFrom(save);
  });
  const undo: Promise<void> = actions.undo();

  await firstValueFrom(saving);

  const nextModels: readonly Model[] = RamenModel.create('Another workspace').getModels();

  projectId.set('another-project');
  projectSelectionChanges.next('another-project');
  TestBed.tick();
  store.restoreModels(nextModels);
  navigate.mockClear();
  save.next();
  await undo;

  expect(store.getModels()).toEqual(nextModels);
  expect(history.canUndo()).toBe(false);
  expect(history.canRedo()).toBe(false);
  expect(navigate).not.toHaveBeenCalled();
});

it('does not replay redo after the model changes outside history', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);

  const node: Node = await actions.createNode({ name: 'Person', baseNodeId: RAMEN_ELEMENT.ENTITY });

  await actions.undo();

  expect(history.canRedo()).toBe(true);

  const external: Node = store.getDraft().createNode({ name: 'Place', refines: RAMEN_ELEMENT.ENTITY }).element;

  store.notifyChange();

  expect(history.canRedo()).toBe(false);

  await actions.redo();

  expect(store.getDraft().getNode(node.id)).toBeUndefined();
  expect(store.getDraft().getNode(external.id)?.name).toBe('Place');
});

it('undoes and redoes relationship cardinality changes in the Relationships tab', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);
  const draft: RamenModel = store.getDraft();
  const text: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const relation: Relation = draft.hasAnnotation(text, note).element;

  store.notifyChange();
  store.setCurrentNodeId(text.id);

  await actions.updateRelation(relation.id, { to: { ...relation.to, bounds: { lowerBound: 1, upperBound: 2 } } });

  expect(history.canRestoreCurrentNode('undo', 'properties')).toBe(false);

  await actions.undo(true, 'properties');

  expect(store.getDraft().getRelation(relation.id)?.to.bounds).toEqual({ lowerBound: 1, upperBound: 2 });

  expect(history.canRestoreCurrentNode('undo', 'relationships')).toBe(true);

  await actions.undo(true, 'relationships');

  expect(store.getDraft().getRelation(relation.id)?.to.bounds).toEqual(relation.to.bounds);

  await actions.redo(true, 'relationships');

  expect(store.getDraft().getRelation(relation.id)?.to.bounds).toEqual({ lowerBound: 1, upperBound: 2 });
});

it('names the annotation rule that blocks a narrower relationship limit', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const translate: MockInstance<TranslocoService['translate']> = vi.spyOn(TestBed.inject(TranslocoService), 'translate');
  const draft: RamenModel = store.getDraft();
  const text: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const relation: Relation = draft.hasAnnotation(text, note).element;

  draft.createAnnotationShape({
    node: note,
    type: 'p',
    relations: [{ relation, direction: 'incoming', bounds: { lowerBound: 0, upperBound: -1 } }],
  });
  store.notifyChange();

  await expect(
    actions.updateRelation(relation.id, { from: { ...relation.from, bounds: { lowerBound: 0, upperBound: 1 } } }),
  ).rejects.toThrow('editor.annotationRelationshipLimitsConflict');
  expect(translate).toHaveBeenCalledWith('editor.annotationRelationshipLimitsConflict', { name: 'p' });
  expect(store.getDraft().getRelation(relation.id)?.from.bounds).toEqual(relation.from.bounds);
  expect(saveModels).not.toHaveBeenCalled();
});

it('keeps a referenced data type intact when removal is rejected', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const type: DataType = await actions.createDataType({ name: 'Shelfmark', baseType: 'String' });
  const base: RamenModel = store.getDraft();
  const child: RamenModel = base.createNextLevel('Edition');
  const node: Node = child.createNode({ name: 'Witness', refines: RAMEN_ELEMENT.COLLECTION }).element;

  child.createAttribute(node, { name: 'shelfmark', typeId: ModelRef.qualify(base.getModel().id, type.id) });
  store.addLevel(child);
  store.notifyChange();
  const before: readonly Model[] = store.getModels();

  await expect(actions.removeDataType(type.id)).rejects.toThrow();
  expect(store.getModels()).toEqual(before);
  expect(store.getDraft().getDataType(type.id)?.name).toBe('Shelfmark');
});

it('does not silently lose text rules when the property changes to a numeric type', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const node: Node = await actions.createNode({ name: 'Text', baseNodeId: RAMEN_ELEMENT.CONTENT });
  const attribute: Attribute = await actions.createAttribute(node.id, {
    name: 'title',
    typeId: DataTypes.String,
    constraints: writeValueRules([], { ...EMPTY_VALUE_RULES, hasRange: true, maximum: 150 }, 'String', 'Title length'),
  });

  await expect(actions.updateAttribute(node.id, attribute.id, { typeId: DataTypes.Integer })).rejects.toThrow(
    'editor.valueRules.changeType',
  );
  expect(store.getDraft().getNode(node.id)?.attributes[0]?.typeId).toBe(DataTypes.String);
});

it('edits data types in the requested level without changing the active level', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const base: RamenModel = store.getDraft();
  const child: RamenModel = base.createNextLevel('Edition');
  const childId: string = child.getModel().id;
  const activeId: string = base.getModel().id;

  store.addLevel(child);
  store.notifyChange();

  const type: DataType = await actions.createDataType({ name: 'EditionCode', baseType: 'String' }, childId);

  expect(store.currentModel()?.id).toBe(activeId);
  expect(
    store
      .getDraft(childId)
      .getModel()
      .classifiers.some((item: Classifier): boolean => item.id === type.id),
  ).toBe(true);
  expect(
    store
      .getDraft(activeId)
      .getModel()
      .classifiers.some((item: Classifier): boolean => item.id === type.id),
  ).toBe(false);

  await actions.updateDataType(type.id, { name: 'EditionIdentifier' }, childId);

  expect(store.getDraft(childId).getDataType(type.id)?.name).toBe('EditionIdentifier');

  await actions.removeDataType(type.id, childId);

  expect(store.getDraft(childId).getDataType(type.id)).toBeUndefined();
  expect(store.currentModel()?.id).toBe(activeId);
});

it('replaces imported property and annotation types atomically and undoes the whole removal', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const base: RamenModel = store.getDraft();
  const type: DataType = base.createDataType({ name: 'Code', baseType: 'String' }).element;
  const child: RamenModel = base.createNextLevel('Edition');
  const node: Node = child.createNode({ name: 'Witness', refines: RAMEN_ELEMENT.COLLECTION }).element;
  const reference: string = ModelRef.qualify(base.getModel().id, type.id);
  const rules: readonly Constraint[] = writeValueRules(
    [],
    { ...EMPTY_VALUE_RULES, hasRange: true, maximum: 20 },
    'String',
    'Length',
  );

  child.createAttribute(node, { name: 'code', typeId: reference, constraints: rules });
  const note: Node = child.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  child.createAnnotationShape({ node: note, type: 'Comment', properties: [{ name: 'code', typeId: reference }] });
  store.addLevel(child);
  store.notifyChange();
  const before: readonly Model[] = store.getModels();
  const target: DataTypeSuggestion = removalTarget(base, type);

  await actions.replaceAndRemoveDataType(target);

  expect(store.getDraft().getDataType(reference)).toBeUndefined();
  expect(store.getDraft(child.getModel().id).getNode(node.id)?.attributes[0]).toMatchObject({
    typeId: 'String',
    constraints: rules,
  });
  expect(store.getDraft(child.getModel().id).getAnnotationShapes()[0]?.properties[0]?.typeId).toBe('String');
  expect(saveModels).toHaveBeenCalledTimes(1);

  await actions.undo();

  expect(store.getModels()).toEqual(before);
  expect(TestBed.inject(ModelHistoryService).canUndo()).toBe(false);

  await actions.redo();

  expect(store.getDraft().getDataType(reference)).toBeUndefined();
});

it('restores properties and type together if saving their replacement fails', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const type: DataType = draft.createDataType({ name: 'Code', baseType: 'String' }).element;
  const node: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;

  draft.createAttribute(node, { name: 'code', typeId: type.id });
  store.notifyChange();
  const before: readonly Model[] = store.getModels();

  saveModels.mockRejectedValueOnce(new Error('Save failed'));

  await expect(
    actions.replaceAndRemoveDataType({
      ref: ModelRef.qualify(draft.getModel().id, type.id),
      modelId: draft.getModel().id,
      dataTypeId: type.id,
      name: type.name,
      baseType: type.baseType,
    }),
  ).rejects.toThrow('Save failed');
  expect(store.getModels()).toEqual(before);
  expect(TestBed.inject(ModelHistoryService).canUndo()).toBe(false);
});

function removalTarget(level: RamenModel, type: DataType): DataTypeSuggestion {
  return {
    ref: ModelRef.qualify(level.getModel().id, type.id),
    modelId: level.getModel().id,
    dataTypeId: type.id,
    name: type.name,
    baseType: type.baseType,
  };
}

it('allows normal property edits after previewing a data type removal', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const type: DataType = draft.createDataType({ name: 'Code', baseType: 'String' }).element;
  const node: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const property: Attribute = draft.createAttribute(node, { name: 'code', typeId: type.id }).element;

  store.notifyChange();
  const gate: InteractionStateService = TestBed.inject(InteractionStateService);

  await actions.updateAttribute(node.id, property.id, { typeId: 'String', name: 'identifier' });
  const copy: Attribute = await actions.duplicateAttribute(node.id, property.id);

  await actions.removeAttribute(node.id, copy.id);
  await actions.undo();

  expect(
    store
      .getDraft()
      .getNode(node.id)
      ?.attributes.some((attribute: Attribute): boolean => attribute.id === copy.id),
  ).toBe(true);

  await actions.redo();
  const properties: readonly Attribute[] = store.getDraft().getNode(node.id)?.attributes ?? [];

  expect(properties).toHaveLength(1);
  expect(properties[0]).toMatchObject({ id: property.id, name: 'identifier', typeId: 'String' });
  expect(gate.current()).toEqual({ phase: 'ready' });
  await expect(actions.createNode({ name: 'Other', baseNodeId: RAMEN_ELEMENT.CONTENT })).resolves.toMatchObject({
    name: 'Other',
  });
  expect(gate.current()).toEqual({ phase: 'ready' });
});

it('adds a property bundle as one undoable command and rejects the whole bundle on conflict', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const node: Node = store.getDraft().createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;

  store.notifyChange();
  const before: readonly Model[] = store.getModels();
  const properties: readonly Attribute[] = await actions.createAttributes(node.id, [
    { name: 'created', typeId: DataTypes.String },
    { name: 'modified', typeId: DataTypes.String },
  ]);

  expect(properties.map((property: Attribute): string => property.name)).toEqual(['created', 'modified']);

  const after: readonly Model[] = store.getModels();

  await actions.undo();

  expect(store.getModels()).toEqual(before);

  await actions.redo();

  expect(store.getModels()).toEqual(after);
  await expect(
    actions.createAttributes(node.id, [
      { name: 'creator', typeId: DataTypes.String },
      { name: 'modified', typeId: DataTypes.String },
    ]),
  ).rejects.toThrow();
  expect(store.getModels()).toEqual(after);
});

it('manages data types in a project level while the read-only RAMEN level is selected', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const ownerId: string = store.getDraft().getModel().id;

  store.selectLevel(0);

  expect(store.currentModel()?.name).toBe('RAMEN');

  const selectedId: string | undefined = store.currentModel()?.id;
  const type: DataType = await actions.createDataType({ name: 'ExternalCode', baseType: 'String' }, ownerId);

  await actions.updateDataType(type.id, { name: 'AuthorityCode' }, ownerId);

  expect(store.getDraft(ownerId).getDataType(type.id)?.name).toBe('AuthorityCode');

  await actions.removeDataType(type.id, ownerId);

  expect(store.getDraft(ownerId).getDataType(type.id)).toBeUndefined();
  expect(store.currentModel()?.id).toBe(selectedId);
});

it('rejects duplicate, built-in and node-conflicting data type names without changing the model', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const first: DataType = await actions.createDataType({ name: 'EditorialCode', baseType: 'String' });
  const second: DataType = await actions.createDataType({ name: 'OtherCode', baseType: 'String' });

  for (const name of ['String', 'string', 'EditorialCode']) {
    await expect(actions.createDataType({ name, baseType: 'String' })).rejects.toMatchObject({ field: 'name' });
  }

  await expect(actions.updateDataType(second.id, { name: first.name })).rejects.toMatchObject({ field: 'name' });
  expect(store.getDraft().getDataType(second.id)?.name).toBe('OtherCode');

  const node: Node = store.getDraft().createNode({ name: 'Person', refines: RAMEN_ELEMENT.ENTITY }).element;

  store.notifyChange();

  await expect(actions.updateDataType(second.id, { name: node.name })).rejects.toMatchObject({ field: 'name' });
  await expect(actions.createNode({ name: first.name, baseNodeId: RAMEN_ELEMENT.CONTENT })).rejects.toMatchObject({
    field: 'name',
  });
  expect(store.getDraft().validate().valid).toBe(true);
});

it('keeps case-only name differences as Core warnings and rejects invalid identifier syntax', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);

  await actions.createDataType({ name: 'Code', baseType: 'String' });
  await actions.createDataType({ name: 'code', baseType: 'String' });

  expect(store.getDraft().validate().valid).toBe(true);
  expect(
    store
      .getDraft()
      .validate()
      .diagnostics.some((issue: Diagnostic): boolean => issue.code === 'CLASSIFIER_NAME_CASE_CONFLICT'),
  ).toBe(true);
  await expect(actions.createDataType({ name: 'Some code', baseType: 'String' })).rejects.toMatchObject({ field: 'name' });
});

it('promotes matching shape properties atomically and undoes the whole promotion in one step', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  for (const type of ['p', 'name'])
    draft.createAnnotationShape({ node: note, type, properties: [{ name: 'text', typeId: DataTypes.String }] });

  store.notifyChange();
  store.setCurrentNodeId(note.id);

  expect(draft.validate().valid).toBe(true);

  const before: readonly Model[] = store.getModels();
  const input: AttributeInput = { name: 'text', typeId: DataTypes.String };
  const plan: ReturnType<typeof planAnnotationPropertySharing> = planAnnotationPropertySharing(draft, note.id, [input]);

  expect(plan.properties).toHaveLength(2);
  expect(plan.properties.every((item: SharedAnnotationProperty): boolean => !item.changed)).toBe(true);

  await actions.shareAnnotationProperties(note.id, [input], plan.signature);
  const after: readonly Model[] = store.getModels();

  expect(store.getDraft().validate().valid).toBe(true);
  expect(
    store
      .getDraft()
      .getNode(note.id)
      ?.attributes.some((item: Attribute): boolean => item.name === 'text'),
  ).toBe(true);
  expect(
    store
      .getDraft()
      .getAnnotationShapes()
      .every((shape: AnnotationShape): boolean => !shape.properties.some((item: Attribute): boolean => item.name === 'text')),
  ).toBe(true);
  expect(saveModels).toHaveBeenCalledTimes(1);

  await actions.undo(true, 'properties');

  expect(store.getModels()).toEqual(before);
  expect(TestBed.inject(ModelHistoryService).canUndo()).toBe(false);

  await actions.redo(true, 'properties');

  expect(store.getModels()).toEqual(after);
});

it('restores all shape definitions if saving a promotion fails', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  draft.createAnnotationShape({ node: note, type: 'p', properties: [{ name: 'text', typeId: DataTypes.String }] });
  store.notifyChange();
  const before: readonly Model[] = store.getModels();
  const inputs: readonly AttributeInput[] = [{ name: 'text', typeId: DataTypes.String }];
  const plan: ReturnType<typeof planAnnotationPropertySharing> = planAnnotationPropertySharing(draft, note.id, inputs);

  saveModels.mockRejectedValueOnce(new Error('Save failed'));

  await expect(actions.shareAnnotationProperties(note.id, inputs, plan.signature)).rejects.toThrow('Save failed');
  expect(store.getModels()).toEqual(before);
  expect(TestBed.inject(ModelHistoryService).canUndo()).toBe(false);
});

it('flags differing shape definitions in the sharing preview', (): void => {
  const draft: RamenModel = TestBed.inject(WorkspaceStore).getDraft();
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  draft.createAnnotationShape({ node: note, type: 'p', properties: [{ name: 'text', typeId: DataTypes.String }] });
  draft.createAnnotationShape({
    node: note,
    type: 'name',
    properties: [{ name: 'text', typeId: DataTypes.String, isReadOnly: true }],
  });

  expect(draft.validate().valid).toBe(true);
  expect(
    planAnnotationPropertySharing(draft, note.id, [{ name: 'text', typeId: DataTypes.String }]).properties.some(
      (item: SharedAnnotationProperty): boolean => item.changed,
    ),
  ).toBe(true);
});

it('does not remove an inherited annotation property when sharing on a refinement', async (): Promise<void> => {
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const base: Node = draft.createNode({ name: 'BaseNote', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  draft.createAnnotationShape({ node: base, type: 'p', properties: [{ name: 'text', typeId: DataTypes.String }] });
  const child: Node = draft.createNode({ name: 'ChildNote', refines: base }).element;

  store.notifyChange();

  expect(draft.validate().valid).toBe(true);

  const before: readonly Model[] = store.getModels();
  const inputs: readonly AttributeInput[] = [{ name: 'text', typeId: DataTypes.String }];
  const plan: ReturnType<typeof planAnnotationPropertySharing> = planAnnotationPropertySharing(draft, child.id, inputs);

  expect(plan.inherited).toHaveLength(1);
  await expect(
    TestBed.inject(WorkspaceActionsService).shareAnnotationProperties(child.id, inputs, plan.signature),
  ).rejects.toThrow();
  expect(store.getModels()).toEqual(before);
  expect(saveModels).not.toHaveBeenCalled();
});

it('requires a new preview if a shape definition changes before confirmation', async (): Promise<void> => {
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const shape: ReturnType<RamenModel['createAnnotationShape']>['element'] = draft.createAnnotationShape({
    node: note,
    type: 'p',
    properties: [{ name: 'text', typeId: DataTypes.String }],
  }).element;
  const inputs: readonly AttributeInput[] = [{ name: 'text', typeId: DataTypes.String }];
  const plan: ReturnType<typeof planAnnotationPropertySharing> = planAnnotationPropertySharing(draft, note.id, inputs);

  draft.updateAnnotationShape(shape.id, {
    properties: shape.properties.map((property: Attribute): Attribute => ({ ...property, description: 'Changed after preview' })),
  });
  store.notifyChange();
  const before: readonly Model[] = store.getModels();

  await expect(
    TestBed.inject(WorkspaceActionsService).shareAnnotationProperties(note.id, inputs, plan.signature),
  ).rejects.toThrow();
  expect(store.getModels()).toEqual(before);
  expect(saveModels).not.toHaveBeenCalled();
});

it('renames a node property and replaces shape declarations as a single undoable change', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const node: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const property: Attribute = draft.createAttribute(node, { name: 'value', typeId: DataTypes.String, isReadOnly: true }).element;

  for (const type of ['p', 'name'])
    draft.createAnnotationShape({ node, type, properties: [{ name: 'text', typeId: DataTypes.String }] });

  store.notifyChange();
  store.setCurrentNodeId(node.id);

  expect(draft.validate().valid).toBe(true);

  const before: readonly Model[] = store.getModels();
  const { id: _id, ...definition }: Attribute = property;
  const input: AttributeInput = { ...definition, name: 'text' };
  const plan: ReturnType<typeof planAnnotationPropertySharing> = planAnnotationPropertySharing(draft, node.id, [input]);

  await actions.shareAnnotationProperties(node.id, [input], plan.signature, property.id);

  expect(store.getDraft().getNode(node.id)?.attributes).toEqual([{ ...property, name: 'text' }]);
  expect(
    store
      .getDraft()
      .getAnnotationShapes()
      .every((shape: AnnotationShape): boolean => shape.properties.length === 0),
  ).toBe(true);
  expect(store.getDraft().validate().valid).toBe(true);
  expect(saveModels).toHaveBeenCalledTimes(1);

  await actions.undo(true, 'properties');

  expect(store.getModels()).toEqual(before);
});

it('renames a local node selected through a qualified chip reference and preserves undo', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const node: Node = await actions.createNode({ name: 'Person', baseNodeId: RAMEN_ELEMENT.ENTITY });
  const modelId: string = store.getDraft().getModel().id;
  const reference: string = ModelRef.qualify(modelId, node.id);

  expect(store.getDraft().getNode(reference)?.id).toBe(node.id);

  await actions.updateNode(reference, { name: 'Writer' });

  expect(store.getDraft().getNode(node.id)?.name).toBe('Writer');

  await actions.undo();

  expect(store.getDraft().getNode(node.id)?.name).toBe('Person');
});

it('does not strip the owner from a foreign reference and accidentally edit a local node', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const node: Node = await actions.createNode({ name: 'Person', baseNodeId: RAMEN_ELEMENT.ENTITY });
  const foreignModelId: string | undefined = store
    .getModels()
    .find((model: Model): boolean => model.id !== store.getDraft().getModel().id)?.id;

  if (!foreignModelId) throw new Error('Missing imported model');

  await expect(actions.updateNode(ModelRef.qualify(foreignModelId, node.id), { name: 'Writer' })).rejects.toThrow();
  expect(store.getDraft().getNode(node.id)?.name).toBe('Person');
});

it('limits property names by code points, not UTF-16 units', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const node: Node = await actions.createNode({ name: 'Text', baseNodeId: RAMEN_ELEMENT.CONTENT });
  const name: string = '𐐨'.repeat(40);
  const attribute: Attribute = await actions.createAttribute(node.id, { name, typeId: DataTypes.String });

  expect(attribute.name).toBe(name);
  await expect(actions.updateAttribute(node.id, attribute.id, { name: name + 'a' })).rejects.toThrow(
    'editor.propertyNameTooLong',
  );
});

it('identifies the exact data type blocking a node rename without changing the model', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const node: Node = await actions.createNode({ name: 'Letter', baseNodeId: RAMEN_ELEMENT.CONTENT });
  const dataType: DataType = await actions.createDataType({ name: 'Shelfmark', baseType: 'String' });
  const before: readonly Model[] = store.getModels();

  await expect(actions.updateNode(node.id, { name: dataType.name })).rejects.toMatchObject({
    field: 'name',
    conflict: {
      kind: 'DataType',
      name: dataType.name,
      modelId: store.currentModel()?.id,
      elementId: dataType.id,
      location: { projectId: 'project', levelIndex: 1 },
    },
  });

  expect(store.getModels()).toEqual(before);
  expect(store.getDraft().getNode(node.id)?.name).toBe('Letter');
});

it('translates the Core reason when rejecting inconsistent relationship limits', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const text: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const relation: Relation = draft.hasAnnotation(text, note).element;

  store.notifyChange();
  const translate: MockInstance<TranslocoService['translate']> = vi.spyOn(TestBed.inject(TranslocoService), 'translate');

  await expect(
    actions.updateRelation(relation.id, { to: { ...relation.to, bounds: { lowerBound: 3, upperBound: 1 } } }),
  ).rejects.toThrow('editor.propertyChangeInvalid');
  expect(translate).toHaveBeenCalledWith('editor.propertyChangeInvalid', {
    reason: 'validation.guidance.relationBounds.description',
  });
  expect(store.getDraft().getRelation(relation.id)?.to.bounds).toEqual(relation.to.bounds);
  expect(saveModels).not.toHaveBeenCalled();
});

it('repairs invalid relationship limits even when Core then reveals an existing annotation error', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const text: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const relation: Relation = draft.hasAnnotation(text, note).element;

  draft.createAnnotationShape({ node: note, type: 'p' });
  const duplicate: AnnotationShape = draft.createAnnotationShape({ node: note, type: 'q' }).element;

  draft.updateAnnotationShape(duplicate.id, { type: 'p' });
  draft.updateRelation(relation.id, { to: { ...relation.to, bounds: { lowerBound: 3, upperBound: 1 } } });
  store.notifyChange();
  const before: readonly string[] = store
    .getDraft()
    .validate()
    .diagnostics.map((issue: Diagnostic): string => issue.code);

  expect(before).toContain('RELATION_END_BOUNDS_INVALID');
  expect(before).not.toContain('RAMEN_ANNOTATION_TYPE_DUPLICATE');

  await actions.updateRelation(relation.id, { to: { ...relation.to, bounds: { lowerBound: 0, upperBound: 1 } } });

  expect(store.getDraft().getRelation(relation.id)?.to.bounds).toEqual({ lowerBound: 0, upperBound: 1 });
  const after: readonly string[] = store
    .getDraft()
    .validate()
    .diagnostics.map((issue: Diagnostic): string => issue.code);

  expect(after).not.toContain('RELATION_END_BOUNDS_INVALID');
  expect(after).toContain('RAMEN_ANNOTATION_TYPE_DUPLICATE');

  await actions.undo();

  expect(store.getDraft().getRelation(relation.id)?.to.bounds).toEqual({ lowerBound: 3, upperBound: 1 });
});

it('imports a required data type and its annotation in one undo step and rolls both back on failure', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const node: Node = store.getDraft().createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  store.notifyChange();
  store.setCurrentNodeId(node.id);
  const before: readonly Model[] = store.getModels();

  await expect(
    actions.importAnnotationDefinition(
      node.id,
      { type: 'review', properties: [{ name: 'status', type: 'EditorialStatus', bounds: { lowerBound: 2, upperBound: 1 } }] },
      [{ name: 'EditorialStatus', baseType: 'String' }],
    ),
  ).rejects.toThrow();
  expect(store.getModels()).toEqual(before);
  expect(saveModels).not.toHaveBeenCalled();

  await actions.importAnnotationDefinition(
    node.id,
    { type: 'review', properties: [{ name: 'status', type: 'EditorialStatus', bounds: { lowerBound: 0, upperBound: 1 } }] },
    [{ name: 'EditorialStatus', baseType: 'String' }],
  );
  const after: readonly Model[] = store.getModels();

  expect(store.getDraft().getAnnotationShapes()).toHaveLength(1);
  expect(
    store
      .getDraft()
      .getModel()
      .classifiers.some((item: Classifier): boolean => item.name === 'EditorialStatus'),
  ).toBe(true);
  await actions.undo();

  expect(store.getModels()).toEqual(before);
  await actions.redo();

  expect(store.getModels()).toEqual(after);
});

it('removes only the selected node annotations in one undo step and preserves shared model elements', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const draft: RamenModel = store.getDraft();
  const note: Node = draft.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const other: Node = draft.createNode({ name: 'Other', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const source: Attribute = draft.createAttribute(note, { name: 'source', typeId: DataTypes.String }).element;
  const link: Relation = draft.hasAnnotation(RAMEN_ELEMENT.CONTENT, note).element;
  const retained: AnnotationShape = draft.createAnnotationShape({ node: other, type: 'retained' }).element;

  draft.createAnnotationShape({ node: note, type: 'p' });
  draft.createAnnotationShape({ node: note, type: 'q' });
  store.notifyChange();
  const before: readonly Model[] = store.getModels();

  await actions.removeNodeAnnotations(note.id);
  const after: readonly Model[] = store.getModels();

  expect(store.getDraft().getAnnotationShapes()).toEqual([retained]);
  expect(store.getDraft().getNode(note.id)?.attributes).toContainEqual(source);
  expect(store.getDraft().getRelation(link.id)).toEqual(link);
  expect(saveModels).toHaveBeenCalledTimes(1);
  await actions.undo();

  expect(store.getModels()).toEqual(before);
  expect(TestBed.inject(ModelHistoryService).canUndo()).toBe(false);
  await actions.redo();

  expect(store.getModels()).toEqual(after);
});

it('rolls back all removed annotations together when saving fails', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const node: Node = store.getDraft().createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;

  store.getDraft().createAnnotationShape({ node, type: 'p' });
  store.getDraft().createAnnotationShape({ node, type: 'q' });
  store.notifyChange();
  const before: readonly Model[] = store.getModels();

  saveModels.mockRejectedValueOnce(new Error('Cannot save'));
  await expect(actions.removeNodeAnnotations(node.id)).rejects.toThrow('Cannot save');

  expect(store.getModels()).toEqual(before);
  expect(TestBed.inject(ModelHistoryService).canUndo()).toBe(false);
});
