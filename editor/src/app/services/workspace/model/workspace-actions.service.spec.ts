import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import {
  ConstraintRegistry,
  DiagnosticPath,
  DataTypes,
  ModelRef,
  type AttributeInfo,
  type Attribute,
  type Diagnostic,
  type Constraint,
  type DataType,
  type Model,
  type Node,
  type Relation,
} from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';
import { firstValueFrom, ReplaySubject, Subject } from 'rxjs';
import { beforeEach, expect, it, vi, type MockInstance } from 'vitest';
import { type ModelRecord } from '../../../models/ModelRecord';
import { WorkspaceStore } from '../../../states/workspace.store';
import { InteractionStateService } from '../../interaction/interaction-state.service';
import { NavigationService } from '../../interaction/navigation.service';
import { ProjectService } from '../../projects/project.service';
import { ModelHistoryService } from './model-history.service';
import { WorkspaceActionsService } from './workspace-actions.service';
import { dependencyRule } from '../../../utils/node-rules';
import { EMPTY_VALUE_RULES, writeValueRules } from '../../../utils/value-rules';

const projectId: WritableSignal<string | null> = signal('project');
const projectSelectionChanges: Subject<string> = new Subject();
const navigate: ReturnType<typeof vi.fn<() => Promise<boolean>>> = vi.fn<() => Promise<boolean>>();
const saveModels: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>();

beforeEach((): void => {
  const models: readonly Model[] = RamenModel.create('Test workspace').getModels();
  const records: WritableSignal<ModelRecord[]> = signal(
    models.map((model, levelIndex): ModelRecord => ({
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
          recordsByLevelIndex: (): Map<number, ModelRecord> => new Map(records().map((record) => [record.levelIndex, record])),
          recordsByModelId: (): Map<string, ModelRecord> => new Map(records().map((record) => [record.gmodel.id, record])),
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

it('blocks model writes during a pending decision', async (): Promise<void> => {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const gate: InteractionStateService = TestBed.inject(InteractionStateService);
  gate.beginDecision('removal-review', 'project', '1');

  await expect(actions.createNode({ name: 'Person', baseNodeId: RAMEN_ELEMENT.ENTITY })).rejects.toThrow();
  expect(saveModels).not.toHaveBeenCalled();
  expect(gate.current().phase).toBe('decision');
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

interface DependencyFixture {
  readonly actions: WorkspaceActionsService;
  readonly store: WorkspaceStore;
  readonly node: Node;
  readonly source: Attribute;
  readonly from: AttributeInfo;
  readonly to: AttributeInfo;
  readonly rule: Constraint;
}

async function createDependencyFixture(): Promise<DependencyFixture> {
  const actions: WorkspaceActionsService = TestBed.inject(WorkspaceActionsService);
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);
  const node: Node = await actions.createNode({ name: 'Image', baseNodeId: RAMEN_ELEMENT.CONTENT });
  const image: Attribute = await actions.createAttribute(node.id, { name: 'imageUrl', typeId: DataTypes.String });
  const source: Attribute = await actions.createAttribute(node.id, { name: 'source', typeId: DataTypes.String });
  const properties: readonly AttributeInfo[] = store.getDraft().getAttributes(node.id);
  const from: AttributeInfo | undefined = properties.find((item): boolean => item.attributeId === image.id);
  const to: AttributeInfo | undefined = properties.find((item): boolean => item.attributeId === source.id);
  if (!from || !to) throw new Error('Missing fixture properties.');
  const rule: Constraint = dependencyRule(from, to, 'Image source');
  store.setCurrentNodeId(node.id);
  await actions.updateNode(node.id, { constraints: [rule] });
  return { actions, store, node, source, from, to, rule };
}

it('undoes and redoes node rules only from the Constraints tab', async (): Promise<void> => {
  const { actions, store, node, rule } = await createDependencyFixture();
  const history: ModelHistoryService = TestBed.inject(ModelHistoryService);
  expect(history.canRestoreCurrentNode('undo', 'constraints')).toBe(true);
  expect(history.canRestoreCurrentNode('undo', 'properties')).toBe(false);
  await actions.undo(true, 'constraints');
  expect(store.getDraft().getNode(node.id)?.constraints ?? []).toHaveLength(0);
  await actions.redo(true, 'constraints');
  expect(store.getDraft().getNode(node.id)?.constraints).toEqual([rule]);
});

it('updates dependencies on importing levels after renaming and blocks removal of referenced properties', async (): Promise<void> => {
  const { actions, store, node, source, from, to, rule } = await createDependencyFixture();
  const base: RamenModel = store.getDraft();
  const child: RamenModel = base.createNextLevel('Edition');
  const specialised: Node = child.createNode({
    name: 'Portrait',
    refines: ModelRef.qualify(base.getModel().id, node.id),
  }).element;
  child.updateNode(specialised.id, { constraints: [dependencyRule(from, to, 'Portrait source')] });
  store.addLevel(child);
  store.notifyChange();
  await actions.updateAttribute(node.id, source.id, { name: 'imageSource' });
  const updated: Constraint | undefined = store.getDraft().getNode(node.id)?.constraints?.[0];
  if (!updated) throw new Error('Missing updated dependency.');
  expect(updated.id).toBe(rule.id);
  expect(updated.expression).toEqual({ dependentRequired: { imageUrl: ['imageSource'] } });
  expect(store.getDraft(child.getModel().id).getNode(specialised.id)?.constraints?.[0]?.expression).toEqual(updated.expression);
  const result: readonly Diagnostic[] = ConstraintRegistry.createDefault().evaluate(updated, {
    modelId: store.getDraft().getModel().id,
    ownerId: node.id,
    target: 'node',
    value: { imageUrl: 'https://example.com/a.jpg' },
    path: DiagnosticPath.root(),
  });
  expect(result).toHaveLength(1);
  await expect(actions.removeAttribute(node.id, source.id)).rejects.toThrow('editor.nodeRules.usedProperty');
  expect(
    store
      .getDraft()
      .getNode(node.id)
      ?.attributes.some((item): boolean => item.id === source.id),
  ).toBe(true);
});
