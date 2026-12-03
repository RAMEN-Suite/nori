import { inject, Injectable } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';
import {
  type Attribute,
  type AttributeInput,
  type CreateNodeInput,
  type CreateAttributeInput,
  type CreateDataTypeInput,
  type DataType,
  type Diagnostic,
  DiagnosticPath,
  ModelFactory,
  ModelNames,
  ModelRef,
  type Model,
  type ModelChange,
  type ModelInput,
  type ModelRemovalPreview,
  type Node,
  type NodeRemovalPreview,
  type Relation,
  type RelationInput,
  type RelationRemovalPreview,
  type UpdateAttributeInput,
  type UpdateDataTypeInput,
  type UpdateNodeInput,
  type UpdateRelationInput,
  type WorkspaceElement,
  type AttributeInfo,
  type Classifier,
  type Id,
} from '@ramen-suite/core/model';
import {
  RamenModel,
  RamenModelFormat,
  type AnnotationShape,
  type AnnotationShapeInput,
  type AnnotationShapeUpdate,
} from '@ramen-suite/core/ramen';
import { type DataTypeSuggestion } from '@ramen-suite/core/model';

import { applyAnnotationImport, annotationTypeConflicts } from '../../../utils/annotations/import';
import { yieldToBrowser } from '../../../utils/browser-tasks';
import { type TransferAnnotation } from '../../../utils/annotations/definitions';
import { type TransferDataType } from '../../../utils/annotations/data-types';
import { FieldValidationError } from '../../../models/field-validation-error';
import { NameConflictError } from '../../../models/name-conflict-error';
import { type GraphView, type ModelRecord, type NodeColours, type ViewSettings } from '../../../models/model-record';
import { ProjectService } from '../../projects/project.service';
import { ModelHistoryService, type HistorySnapshot, type NodeHistorySection } from './model-history.service';
import { WorkspaceStore } from '../../../states/workspace.store';
import { InteractionStateService } from '../../interaction/interaction-state.service';
import { availableName, copyName, nameLength, PROPERTY_NAME_MAX_LENGTH } from '../../../utils/model-names';
import { builtinType, isValueRule } from '../../../utils/value-rules';
import { validationGuidance } from '../../../utils/validation-guidance';
import { introducedValidationIssues } from '../../../utils/validation-changes';
import { planAnnotationPropertySharing, type AnnotationPropertySharingPlan } from '../../../utils/annotations/property-sharing';
import { planDataTypeRemoval, type DataTypeRemovalPlan } from '../../../utils/data-type-removal';

export type CreateLevelInput = Required<Pick<ModelInput, 'name' | 'uri' | 'version'>> & Pick<ModelInput, 'description'>;
export type UpdateLevelInput = CreateLevelInput;

const CLASSIFIER_NAME_MESSAGES: Readonly<Record<string, string>> = {
  CLASSIFIER_NAME_INVALID: 'editor.classifierNameInvalid',
  CLASSIFIER_NAME_DUPLICATE: 'editor.classifierNameTaken',
  NODE_NAME_DUPLICATE: 'editor.classifierNameTaken',
  DATATYPE_NAME_DUPLICATE: 'editor.classifierNameTaken',
  DATATYPE_NAME_RESERVED: 'editor.dataTypes.nameReserved',
};

/** Applies model changes through RAMEN Core and persists the resulting workspace. */
@Injectable({ providedIn: 'root' })
export class WorkspaceActionsService {
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly store: WorkspaceStore = inject(WorkspaceStore);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly history: ModelHistoryService = inject(ModelHistoryService);

  private readonly interactions: InteractionStateService = inject(InteractionStateService);

  private pendingSave: Promise<void> = Promise.resolve();

  public async createNode(input: CreateNodeInput): Promise<Node> {
    this.interactions.assertCanMutate();
    this.requireAvailableNodeName(input.name);

    return this.persistValidatedChange((draft: RamenModel): ModelChange<Node> =>
      draft.createNode({ name: input.name, description: input.description, refines: input.baseNodeId }),
    );
  }

  public async updateNode(nodeId: string, patch: UpdateNodeInput): Promise<void> {
    this.interactions.assertCanMutate();

    const modelId: string = this.store.getDraft().getModel().id;

    if (ModelRef.isQualified(nodeId) && ModelRef.splitQualified(nodeId).modelId !== modelId)
      throw new Error(this.translations.translate('editor.nodeUnavailable'));

    const localId: string = ModelRef.localId(nodeId);

    if (patch.name !== undefined) this.requireAvailableNodeName(patch.name, localId);

    await this.persistValidatedChange((draft: RamenModel): ModelChange<Node> => draft.updateNode(localId, patch));
  }

  public getAvailableNodeName(preferred: string): string {
    const names: ReadonlySet<string> = this.usedNodeNames();

    return availableName(preferred, (name: string): boolean => names.has(name), ModelNames.CLASSIFIER_MAX_LENGTH);
  }

  public previewNodeRemoval(nodeId: string): NodeRemovalPreview {
    this.interactions.assertCanMutate();

    return this.store.getDraft().previewNodeRemoval(nodeId);
  }

  public async removeNode(nodeId: string, cascade: boolean = false): Promise<void> {
    return this.mutate(async (): Promise<void> => {
      this.store.getDraft().removeNode(nodeId, { cascade });
      await this.saveWorkspace();
    });
  }

  public async duplicateNode(nodeId: string): Promise<Node> {
    return this.mutate(async (): Promise<Node> => {
      const draft: RamenModel = this.store.getDraft();
      const node: Node | undefined = draft.getNode(nodeId);

      if (!node) throw new Error(this.translations.translate('editor.nodeUnavailable'));

      const copy: Node = draft.createNode({
        name: this.getAvailableNodeName(`${node.name}Copy`),
        refines: node.superTypes[0],
        constraints: node.constraints,
      }).element;

      for (const attribute of node.attributes) {
        const { id: _id, ...input }: Attribute = attribute;

        draft.createAttribute(copy, input);
      }

      this.duplicateRelations(draft, node, copy);
      await this.saveWorkspace();

      return copy;
    });
  }

  public async createAttribute(nodeId: string, input: AttributeInput): Promise<Attribute> {
    this.interactions.assertCanMutate();

    this.requirePropertyNameLength(input.name);

    return this.persistValidatedChange((draft: RamenModel): ModelChange<Attribute> => draft.createAttribute(nodeId, input));
  }

  public async createAttributes(nodeId: string, inputs: readonly AttributeInput[]): Promise<readonly Attribute[]> {
    this.interactions.assertCanMutate();

    if (!inputs.length) return [];

    for (const input of inputs) this.requirePropertyNameLength(input.name);

    return this.persistValidatedChange((draft: RamenModel): ModelChange<readonly Attribute[]> => {
      const properties: Attribute[] = inputs.map(
        (input: AttributeInput): Attribute => draft.createAttribute(nodeId, input).element,
      );

      return { element: properties, validation: draft.validate() };
    });
  }

  public async shareAnnotationProperties(
    nodeId: string,
    inputs: readonly AttributeInput[],
    signature: string,
    attributeId?: string,
  ): Promise<readonly Attribute[]> {
    this.interactions.assertCanMutate();

    if (attributeId && inputs.length !== 1)
      throw new Error(this.translations.translate('editor.workspaceErrors.singlePropertyRequired'));

    if (inputs.some((input: AttributeInput): boolean => !input.typeId))
      throw new FieldValidationError('typeId', this.translations.translate('editor.workspaceErrors.propertyDataTypeRequired'));

    for (const input of inputs) this.requirePropertyNameLength(input.name);

    return this.persistValidatedChange((draft: RamenModel): ModelChange<readonly Attribute[]> => {
      const plan: AnnotationPropertySharingPlan = planAnnotationPropertySharing(draft, nodeId, inputs);

      if (plan.inherited.length)
        throw new FieldValidationError(
          'name',
          this.translations.translate('editor.sharedAnnotationProperty.inherited', { names: plan.inherited.join(', ') }),
        );

      if (plan.signature !== signature) throw new Error(this.translations.translate('editor.sharedAnnotationProperty.changed'));

      for (const item of plan.properties) {
        const owner: RamenModel = draft.openLevel(item.modelId);
        const shape: AnnotationShape | undefined = owner
          .getAnnotationShapes()
          .find((shape: AnnotationShape): boolean => shape.id === item.shapeId);

        if (!shape) throw new Error(this.translations.translate('editor.sharedAnnotationProperty.changed'));

        owner.updateAnnotationShape(shape.id, {
          properties: shape.properties.filter((property: Attribute): boolean => property.id !== item.property.id),
        });
      }

      const properties: Attribute[] = inputs.map((input: AttributeInput): Attribute =>
        attributeId
          ? draft.updateAttribute(nodeId, attributeId, { name: input.name }).element
          : draft.createAttribute(nodeId, input).element,
      );

      return { element: properties, validation: draft.validate() };
    });
  }

  public async createDataType(input: CreateDataTypeInput, modelId?: string): Promise<DataType> {
    this.interactions.assertCanMutate();

    return this.persistValidatedChange((draft: RamenModel): ModelChange<DataType> => draft.createDataType(input), modelId);
  }

  public async updateDataType(id: string, input: UpdateDataTypeInput, modelId?: string): Promise<void> {
    this.interactions.assertCanMutate();
    await this.persistValidatedChange((draft: RamenModel): ModelChange<DataType> => draft.updateDataType(id, input), modelId);
  }

  public async removeDataType(id: string, modelId?: string): Promise<void> {
    this.interactions.assertCanMutate();
    await this.persistValidatedChange((draft: RamenModel): ModelChange<DataType> => draft.removeDataType(id), modelId);
  }

  public async replaceAndRemoveDataType(target: DataTypeSuggestion): Promise<void> {
    this.interactions.assertCanMutate();
    await this.mutate(async (): Promise<void> => {
      const plan: DataTypeRemovalPlan = planDataTypeRemoval(this.store.getModels(), target, (issue: Diagnostic): string =>
        this.validationReason(issue.code),
      );

      if (plan.errors.length) throw new Error(plan.errors.join('\n'));

      this.store.restoreModels(plan.models);
      await this.saveWorkspace();
    });
  }

  public async updateAttribute(nodeId: string, attributeId: string, patch: UpdateAttributeInput): Promise<void> {
    this.interactions.assertCanMutate();

    const current: Attribute | undefined = this.store
      .getDraft()
      .getNode(nodeId)
      ?.attributes.find((attribute: Attribute): boolean => attribute.id === attributeId);
    const currentName: string | undefined = current?.name;

    if (current && patch.typeId && current.constraints?.some(isValueRule)) {
      const base: (reference: string) => string | undefined = (reference: string): string | undefined =>
        builtinType(reference) ?? this.store.getDraft().getDataType(reference)?.baseType;

      if (base(current.typeId) !== base(patch.typeId)) {
        throw new FieldValidationError('typeId', this.translations.translate('editor.valueRules.changeType'));
      }
    }

    if (patch.name !== undefined && patch.name !== currentName) this.requirePropertyNameLength(patch.name);

    await this.persistValidatedChange((draft: RamenModel): ModelChange<Attribute> =>
      draft.updateAttribute(nodeId, attributeId, patch),
    );
  }

  public async duplicateAttribute(nodeId: string, attributeId: string): Promise<Attribute> {
    this.interactions.assertCanMutate();

    const draft: RamenModel = this.store.getDraft();
    const attribute: Attribute | undefined = draft
      .getNode(nodeId)
      ?.attributes.find((item: Attribute): boolean => item.id === attributeId);

    if (!attribute) throw new Error(this.translations.translate('editor.workspaceErrors.propertyUnavailable'));

    const name: string = this.getAvailableAttributeName(nodeId, copyName(attribute.name, PROPERTY_NAME_MAX_LENGTH));
    const { id: _id, ...values }: Attribute = attribute;
    const input: AttributeInput = { ...values, name, isKey: false };

    return this.createAttribute(nodeId, input);
  }

  public getAvailableAttributeName(nodeId: string, preferred: string): string {
    const names: ReadonlySet<string> = new Set(
      this.store
        .getDraft()
        .getAttributes(nodeId)
        .map((item: AttributeInfo): string => item.name),
    );

    return availableName(preferred, (name: string): boolean => names.has(name), PROPERTY_NAME_MAX_LENGTH);
  }

  public async reorderAttributes(nodeId: string, ids: readonly string[]): Promise<void> {
    return this.mutate(async (): Promise<void> => {
      const modelId: string | undefined = this.store.currentModel()?.id;
      const models: readonly Model[] = this.store.getModels();
      const model: Model | undefined = models.find((item: Model): boolean => item.id === modelId);
      const node: Node | undefined = model?.classifiers.find(
        (item: Classifier): item is Node => item.kind === 'Node' && item.id === nodeId,
      );

      if (!model || !node) throw new Error(this.translations.translate('editor.propertyOrderChanged'));

      const ordered: Attribute[] = this.orderAttributes(node.attributes, ids);

      if (ordered.every((attribute: Attribute, index: number): boolean => attribute.id === node.attributes[index]?.id)) return;

      const updated: Model = {
        ...model,
        classifiers: model.classifiers.map((item: Classifier): Classifier =>
          item.id === nodeId ? { ...node, attributes: ordered } : item,
        ),
      };

      this.store.restoreModels(models.map((item: Model): Model => (item.id === modelId ? updated : item)));
      await this.saveWorkspace();
    });
  }

  public async removeAttribute(nodeId: string, attributeId: string): Promise<void> {
    return this.mutate(async (): Promise<void> => {
      this.store.getDraft().removeAttribute(nodeId, attributeId);
      await this.saveWorkspace();
    });
  }

  public async createAnnotationShape(input: AnnotationShapeInput): Promise<AnnotationShape> {
    this.interactions.assertCanMutate();

    return this.persistValidatedChange((draft: RamenModel): ModelChange<AnnotationShape> => draft.createAnnotationShape(input));
  }

  public async createAnnotationShapes(inputs: readonly AnnotationShapeInput[]): Promise<readonly AnnotationShape[]> {
    this.interactions.assertCanMutate();

    if (!inputs.length) return [];

    return this.persistValidatedChange((draft: RamenModel): ModelChange<readonly AnnotationShape[]> => ({
      element: inputs.map((input: AnnotationShapeInput): AnnotationShape => draft.createAnnotationShape(input).element),
      validation: draft.validate(),
    }));
  }

  public async importAnnotationDefinition(
    nodeId: string,
    annotation: TransferAnnotation,
    types: readonly TransferDataType[],
  ): Promise<AnnotationShape> {
    this.interactions.assertCanMutate();

    return this.persistValidatedChange((draft: RamenModel): ModelChange<AnnotationShape> => {
      const conflicts: readonly string[] = annotationTypeConflicts(
        annotation,
        types,
        draft.getModels(),
        draft.suggestDataTypes(),
      );

      if (conflicts.length)
        throw new Error(this.translations.translate('editor.shapes.transfer.conflictingTypes', { names: conflicts.join(', ') }));

      return applyAnnotationImport(draft, nodeId, annotation, types);
    });
  }

  public async updateAnnotationShape(shapeId: string, input: AnnotationShapeUpdate): Promise<AnnotationShape> {
    this.interactions.assertCanMutate();

    return this.persistValidatedChange((draft: RamenModel): ModelChange<AnnotationShape> =>
      draft.updateAnnotationShape(shapeId, input),
    );
  }

  public async removeAnnotationShape(shapeId: string): Promise<void> {
    this.interactions.assertCanMutate();

    await this.persistValidatedChange((draft: RamenModel): ModelChange<AnnotationShape> => draft.removeAnnotationShape(shapeId));
  }

  public async removeNodeAnnotations(nodeId: string): Promise<void> {
    this.interactions.assertCanMutate();

    const model: Model | null = this.store.currentModel();
    const shapes: readonly AnnotationShape[] =
      model && RamenModelFormat.isDocument(model)
        ? model.annotations.filter((shape: AnnotationShape): boolean => shape.annotationId === nodeId)
        : [];

    if (!shapes.length) return;

    await this.persistValidatedChange(async (draft: RamenModel): Promise<ModelChange<readonly AnnotationShape[]>> => {
      const removed: AnnotationShape[] = [];

      for (const shape of shapes) {
        removed.push(draft.removeAnnotationShape(shape.id).element);
        await yieldToBrowser();
      }

      return { element: removed, validation: draft.validate() };
    });
  }

  public async saveShapeProperty(shapeId: string, input: AttributeInput, attributeId?: string): Promise<Attribute> {
    this.interactions.assertCanMutate();

    this.requirePropertyNameLength(input.name);
    const shape: AnnotationShape = this.requireShape(shapeId);
    const current: Attribute | undefined = shape.properties.find((item: Attribute): boolean => item.id === attributeId);

    if (attributeId && !current) throw new Error(this.translations.translate('editor.workspaceErrors.propertyUnavailable'));

    if (shape.properties.some((item: Attribute): boolean => item.id !== attributeId && item.name === input.name)) {
      throw new FieldValidationError('name', this.translations.translate('editor.propertyNameTaken'));
    }

    if (!input.typeId) throw new Error(this.translations.translate('editor.workspaceErrors.propertyDataTypeRequired'));

    const values: CreateAttributeInput = {
      ...input,
      typeId: input.typeId,
      bounds: input.bounds ?? { lowerBound: 0, upperBound: 1 },
      constraints: input.constraints ? [...input.constraints] : undefined,
    };
    const created: Attribute = ModelFactory.createAttribute(values);
    const attribute: Attribute = {
      ...current,
      ...created,
      id: current?.id ?? created.id,
      ...('description' in input ? { description: input.description } : {}),
    };
    const properties: readonly Attribute[] = current
      ? shape.properties.map((item: Attribute): Attribute => (item.id === current.id ? attribute : item))
      : [...shape.properties, attribute];

    await this.persistValidatedChange((draft: RamenModel): ModelChange<AnnotationShape> =>
      draft.updateAnnotationShape(shapeId, { properties }),
    );

    return attribute;
  }

  public async removeShapeProperty(shapeId: string, attributeId: string): Promise<void> {
    this.interactions.assertCanMutate();

    const shape: AnnotationShape = this.requireShape(shapeId);

    await this.persistValidatedChange((draft: RamenModel): ModelChange<AnnotationShape> =>
      draft.updateAnnotationShape(shapeId, {
        properties: shape.properties.filter((item: Attribute): boolean => item.id !== attributeId),
      }),
    );
  }

  private requireShape(shapeId: string): AnnotationShape {
    const shape: AnnotationShape | undefined = this.store
      .getDraft()
      .getAnnotationShapes()
      .find((item: AnnotationShape): boolean => item.id === shapeId);

    if (!shape) throw new Error(this.translations.translate('editor.workspaceErrors.annotationUnavailable'));

    return shape;
  }

  private async persistValidatedChange<T>(
    edit: (draft: RamenModel) => ModelChange<T> | Promise<ModelChange<T>>,
    modelId?: string,
  ): Promise<T> {
    return this.mutate(async (): Promise<T> => {
      await this.requireValidChange(edit, modelId);
      const result: T = (await edit(this.store.getDraft(modelId))).element;

      await this.saveWorkspace();

      return result;
    });
  }

  public async createRelation(input: RelationInput): Promise<Relation> {
    return this.mutate(async (): Promise<Relation> => {
      const draft: RamenModel = this.store.getDraft();
      const relation: Relation = draft.createRelation(input).element;

      await this.saveWorkspace();

      return relation;
    });
  }

  public async updateRelation(relationId: string, patch: UpdateRelationInput): Promise<void> {
    this.interactions.assertCanMutate();

    await this.persistValidatedChange((draft: RamenModel): ModelChange<Relation> => draft.updateRelation(relationId, patch));
  }

  public undo(currentNodeOnly: boolean = false, section?: NodeHistorySection): Promise<void> {
    return this.restoreHistory('undo', currentNodeOnly, section);
  }

  public redo(currentNodeOnly: boolean = false, section?: NodeHistorySection): Promise<void> {
    return this.restoreHistory('redo', currentNodeOnly, section);
  }

  private restoreHistory(direction: 'undo' | 'redo', currentNodeOnly: boolean, section?: NodeHistorySection): Promise<void> {
    const projectId: string | null = this.projects.selectedProjectId();

    if (!projectId) return Promise.resolve();

    return this.interactions.mutate(projectId, (): Promise<void> =>
      this.history[direction](
        (views: ReadonlyMap<string, ViewSettings>): Promise<void> => this.saveWorkspace(views),
        currentNodeOnly,
        section,
      ),
    );
  }

  public previewRelationRemoval(id: string): RelationRemovalPreview {
    this.interactions.assertCanMutate();

    return this.store.getDraft().previewRelationRemoval(id);
  }

  public async removeRelation(id: string, cascade: boolean = false): Promise<void> {
    return this.mutate(async (): Promise<void> => {
      const draft: RamenModel = this.store.getDraft();

      draft.removeRelation(id, { cascade });
      await this.saveWorkspace();
    });
  }

  public async createLevel(input: CreateLevelInput): Promise<number> {
    return this.mutate(async (): Promise<number> => {
      const parent: RamenModel | null = this.store.getCreationParent();
      const next: RamenModel = parent ? parent.createNextLevel(input) : RamenModel.create(input);

      this.store.addLevel(next);
      await this.saveWorkspace();

      return this.projects.recordsByModelId().get(next.getModel().id)?.levelIndex ?? 1;
    });
  }

  public async updateLevel(levelIndex: number, input: UpdateLevelInput): Promise<void> {
    return this.mutate(async (): Promise<void> => {
      const record: ModelRecord = this.requireModelRecord(levelIndex);

      this.store.getWorkspace().openLevel(record.gmodel.id).updateModel(input);
      await this.saveWorkspace();
    });
  }

  public previewLevelRemoval(levelIndex: number): ModelRemovalPreview {
    this.interactions.assertCanMutate();

    const record: ModelRecord = this.requireModelRecord(levelIndex);

    return this.store.getParentLevel(record.gmodel.id).previewNextLevelRemoval(record.gmodel.id);
  }

  public async removeLevel(levelIndex: number, cascade: boolean = false): Promise<void> {
    return this.mutate(async (): Promise<void> => {
      const record: ModelRecord = this.requireModelRecord(levelIndex);
      const removed: ModelRemovalPreview = this.store
        .getParentLevel(record.gmodel.id)
        .removeNextLevel(record.gmodel.id, { cascade });

      this.store.removeLevels(removed.models.map((model: { readonly id: Id; readonly name: string }): string => model.id));
      await this.saveWorkspace();
    });
  }

  public async updateNodeColours(recordId: string, colours: NodeColours): Promise<void> {
    await this.saveView(recordId, { nodeColors: colours });
  }

  public async addVisibleNode(reference: string): Promise<void> {
    this.interactions.assertCanMutate();
    const record: ModelRecord | null = this.store.currentModelRecord();

    if (!record || record.view?.visibleNodeRefs?.includes(reference)) return;

    const node: Node | undefined = this.store.getDraft().getNode(reference);

    if (!node) throw new Error(this.translations.translate('editor.nodeUnavailable'));

    this.requireAvailableNodeName(node.name);
    await this.saveView(record.modelId, { visibleNodeRefs: [...(record.view?.visibleNodeRefs ?? []), reference] });
  }

  public previewVisibleNodeRemoval(reference: string): RelationRemovalPreview {
    this.interactions.assertCanMutate();

    const draft: RamenModel = this.store.getDraft();
    const affected: Map<string, WorkspaceElement> = new Map();

    for (const relation of draft.getModel().relations) {
      if (relation.from.nodeId !== reference && relation.to.nodeId !== reference) continue;

      for (const item of draft.previewRelationRemoval(relation.id).relations) {
        affected.set(`${item.modelId}:${item.elementId}`, item);
      }
    }

    return { relations: [...affected.values()] };
  }

  public async removeVisibleNode(reference: string, cascade: boolean = false): Promise<void> {
    return this.mutate(async (): Promise<void> => {
      const record: ModelRecord | null = this.store.currentModelRecord();

      if (!record) return;

      const draft: RamenModel = this.store.getDraft();
      const connected: Relation[] = draft
        .getModel()
        .relations.filter(
          (relation: Relation): boolean => relation.from.nodeId === reference || relation.to.nodeId === reference,
        );

      if (connected.length && !cascade) throw new Error(this.translations.translate('editor.baseNodeConnected'));

      for (const relation of connected) {
        if (draft.getModel().relations.some((item: Relation): boolean => item.id === relation.id)) {
          draft.removeRelation(relation.id, { cascade: true });
        }
      }

      if (connected.length) await this.saveWorkspace();

      await this.saveView(record.modelId, {
        visibleNodeRefs: (record.view?.visibleNodeRefs ?? []).filter((ref: string): boolean => ref !== reference),
      });
    });
  }

  public async updateGraphView(recordId: string, graph: GraphView): Promise<void> {
    await this.saveView(recordId, { graph });
  }

  private async saveWorkspace(recoveredViews?: ReadonlyMap<string, ViewSettings>): Promise<void> {
    this.store.notifyChange();
    const projectId: string | null = this.projects.selectedProjectId();

    if (!projectId) throw new Error(this.translations.translate('editor.workspaceErrors.noProjectSelected'));

    const models: readonly Model[] = this.store.getModels();

    await this.enqueueSave((): Promise<void> => this.projects.saveModels(projectId, models, recoveredViews));
  }

  private mutate<T>(operation: () => Promise<T>): Promise<T> {
    const projectId: string | null = this.projects.selectedProjectId();

    if (!projectId) throw new Error(this.translations.translate('editor.workspaceErrors.noProjectSelected'));

    return this.interactions.mutate(projectId, async (): Promise<T> => {
      const before: HistorySnapshot = this.history.capture();

      try {
        const result: T = await operation();

        this.history.record(before);

        return result;
      } catch (error: unknown) {
        this.history.rollback(before);
        throw error;
      }
    });
  }

  private requireModelRecord(levelIndex: number): ModelRecord {
    const record: ModelRecord | undefined = this.projects.recordsByLevelIndex().get(levelIndex);

    if (!record) throw new Error(this.translations.translate('editor.workspaceErrors.modelUnavailable'));

    return record;
  }

  private async saveView(recordId: string, patch: Partial<ViewSettings>): Promise<void> {
    const record: ModelRecord | undefined = this.projects
      .records()
      .find((item: ModelRecord): boolean => item.modelId === recordId);

    if (!record) return;

    await this.enqueueSave(async (): Promise<void> => {
      const exists: boolean = this.projects
        .records()
        .some((item: ModelRecord): boolean => item.modelId === recordId && item.projectId === record.projectId);

      if (exists) await this.projects.updateView(recordId, patch);
    });
  }

  private async enqueueSave(action: () => Promise<void>): Promise<void> {
    const save: Promise<void> = this.pendingSave.then(action);

    this.pendingSave = save.catch((): void => undefined);
    await save;
  }

  private orderAttributes(attributes: readonly Attribute[], ids: readonly string[]): Attribute[] {
    const existing: ReadonlySet<string> = new Set(attributes.map((attribute: Attribute): string => attribute.id));

    if (
      ids.length !== existing.size ||
      new Set(ids).size !== ids.length ||
      ids.some((id: string): boolean => !existing.has(id))
    ) {
      throw new Error(this.translations.translate('editor.propertyOrderChanged'));
    }

    return [...attributes].sort((left: Attribute, right: Attribute): number => ids.indexOf(left.id) - ids.indexOf(right.id));
  }

  private requirePropertyNameLength(name: string): void {
    if (nameLength(name.trim()) <= PROPERTY_NAME_MAX_LENGTH) return;

    throw new FieldValidationError(
      'name',
      this.translations.translate('editor.propertyNameTooLong', { maximum: PROPERTY_NAME_MAX_LENGTH }),
    );
  }

  private async requireValidChange<T>(
    edit: (draft: RamenModel) => ModelChange<T> | Promise<ModelChange<T>>,
    modelId?: string,
  ): Promise<void> {
    const trial: RamenModel = this.store.getDraft(modelId).snapshot();
    const models: readonly Model[] = this.store.getModels().filter(RamenModelFormat.isDocument);
    const previous: ReadonlyMap<string, readonly Diagnostic[]> = new Map(
      models.map((model: Model): readonly [string, readonly Diagnostic[]] => [
        model.id,
        this.store.getDraft(model.id).validate().diagnostics,
      ]),
    );

    await edit(trial);
    const issue: Diagnostic | undefined = models.flatMap((model: Model): readonly Diagnostic[] =>
      introducedValidationIssues(previous.get(model.id) ?? [], trial.openLevel(model.id).validate().diagnostics),
    )[0];

    if (!issue) return;

    throw this.validationError(issue, trial.getModels());
  }

  private validationError(issue: Diagnostic, models: readonly Model[]): Error {
    if (issue.code === 'RAMEN_ANNOTATION_BOUNDS_INVALID') {
      const shape: AnnotationShape | undefined = this.findAnnotationForRelationshipDiagnostic(issue, models);

      if (shape) {
        return new FieldValidationError(
          'maximum',
          this.translations.translate('editor.annotationRelationshipLimitsConflict', { name: shape.type }),
        );
      }
    }

    const messageKeys: Record<string, string> = {
      RAMEN_ANNOTATION_TYPE_DUPLICATE: 'editor.shapes.nameTaken',
      ...CLASSIFIER_NAME_MESSAGES,
      ATTRIBUTE_NAME_DUPLICATE: 'editor.propertyNameTaken',
      ATTRIBUTE_NAME_SHADOWS_SUPERTYPE: 'editor.propertyNameTaken',
      ATTRIBUTE_MULTIPLE_KEYS: 'editor.propertyMultipleKeys',
      ATTRIBUTE_BOUNDS_INVALID: 'editor.propertyInvalidBounds',
      ATTRIBUTE_KEY_BOUNDS_INVALID: 'editor.propertyKeyBounds',
    };
    const key: string = messageKeys[issue.code] ?? 'editor.propertyChangeInvalid';
    const message: string = this.translations.translate(key, { reason: this.validationReason(issue.code) });
    const fields: Record<string, string> = {
      RAMEN_ANNOTATION_TYPE_EMPTY: 'name',
      RAMEN_ANNOTATION_TYPE_DUPLICATE: 'name',
      NODE_NAME_DUPLICATE: 'name',
      CLASSIFIER_NAME_INVALID: 'name',
      CLASSIFIER_NAME_DUPLICATE: 'name',
      DATATYPE_NAME_DUPLICATE: 'name',
      DATATYPE_NAME_RESERVED: 'name',
      ATTRIBUTE_NAME_DUPLICATE: 'name',
      ATTRIBUTE_NAME_SHADOWS_SUPERTYPE: 'name',
      ATTRIBUTE_MULTIPLE_KEYS: 'key',
      ATTRIBUTE_KEY_BOUNDS_INVALID: 'key',
      ATTRIBUTE_BOUNDS_INVALID: 'maximum',
      RAMEN_ANNOTATION_BOUNDS_INVALID: 'maximum',
      RAMEN_ANNOTATION_RELATION_INVALID: 'relations',
    };
    const field: string | undefined = fields[issue.code];

    return field ? new FieldValidationError(field, message) : new Error(message);
  }

  private validationReason(code: string): string {
    return this.translations.translate(`validation.guidance.${validationGuidance(code)}.description`);
  }

  private findAnnotationForRelationshipDiagnostic(
    { ref, path }: Diagnostic,
    models: readonly Model[],
  ): AnnotationShape | undefined {
    if (!ref) return undefined;

    const model: Model | undefined = models.find(
      (entry: Model): boolean =>
        DiagnosticPath.root()
          .property('models')
          .property(entry.id)
          .property('annotations')
          .property(ref)
          .property('relations')
          .toString() === path,
    );

    return RamenModelFormat.isDocument(model)
      ? model.annotations.find((entry: AnnotationShape): boolean => entry.id === ref)
      : undefined;
  }

  private requireAvailableNodeName(name: string, excludedId?: string): void {
    if (!ModelNames.isClassifierName(name)) {
      throw new FieldValidationError('name', this.translations.translate('editor.classifierNameInvalid'));
    }

    if (this.usedNodeNames(excludedId).has(ModelNames.normaliseClassifierName(name))) {
      throw (
        this.nameConflict(name, excludedId) ??
        new FieldValidationError('name', this.translations.translate('editor.classifierNameTaken'))
      );
    }
  }

  private nameConflict(name: string, excludedId?: string): NameConflictError | undefined {
    const model: Model = this.store.getDraft().getModel();
    let owner: string = model.id;
    let classifier: Classifier | undefined = model.classifiers.find(
      (item: Classifier): boolean =>
        item.id !== excludedId && ModelNames.normaliseClassifierName(item.name) === ModelNames.normaliseClassifierName(name),
    );

    if (!classifier) {
      for (const reference of this.visibleNodeReferences()) {
        const node: Node | undefined = this.store.getDraft().getNode(reference);

        if (
          !node ||
          node.id === excludedId ||
          ModelNames.normaliseClassifierName(node.name) !== ModelNames.normaliseClassifierName(name)
        )
          continue;

        classifier = node;
        owner = ModelRef.isQualified(reference) ? ModelRef.splitQualified(reference).modelId : model.id;
        break;
      }
    }

    return classifier ? this.conflictError(classifier, owner) : undefined;
  }

  private conflictError(classifier: Classifier, modelId: string): NameConflictError | undefined {
    const record: ModelRecord | undefined = this.projects.recordsByModelId().get(modelId);
    const projectId: string | null = this.projects.loadedProjectId();

    if (!record || !projectId) return undefined;

    return new NameConflictError(this.translations.translate('editor.classifierNameTaken'), {
      kind: classifier.kind,
      name: classifier.name,
      modelName: record.name,
      modelId,
      elementId: classifier.id,
      location: {
        projectId,
        levelIndex: record.levelIndex,
        ...(classifier.kind === 'Node' ? { nodeId: classifier.id } : {}),
      },
    });
  }

  private visibleNodeReferences(): readonly string[] {
    const model: Model = this.store.getDraft().getModel();

    return [
      ...(this.store.currentModelRecord()?.view?.visibleNodeRefs ?? []),
      ...model.relations.flatMap((relation: Relation): string[] => [relation.from.nodeId, relation.to.nodeId]),
      ...this.store
        .getDraft()
        .getAnnotationShapes()
        .map((annotation: AnnotationShape): string => annotation.annotationId),
    ];
  }

  private usedNodeNames(excludedId?: string): ReadonlySet<string> {
    const draft: RamenModel = this.store.getDraft();
    const model: Model = draft.getModel();
    const names: Set<string> = new Set(
      model.classifiers
        .filter((item: Classifier): boolean => item.id !== (excludedId ? ModelRef.localId(excludedId) : undefined))
        .map((item: Classifier): string => ModelNames.normaliseClassifierName(item.name)),
    );

    const references: readonly string[] = this.visibleNodeReferences();

    for (const reference of new Set(references)) {
      const node: Node | undefined = draft.getNode(reference);

      if (node && node.id !== excludedId) names.add(node.name);
    }

    return names;
  }

  private duplicateRelations(draft: RamenModel, source: Node, copy: Node): void {
    for (const relation of draft.getModel().relations) {
      if (relation.from.nodeId !== source.id && relation.to.nodeId !== source.id) continue;

      const from: string = relation.from.nodeId === source.id ? copy.id : relation.from.nodeId;
      const to: string = relation.to.nodeId === source.id ? copy.id : relation.to.nodeId;

      draft.createRelation({
        name: relation.name,
        refines: relation.superTypes[0],
        from: { nodeId: from, bounds: relation.from.bounds, constraints: relation.from.constraints },
        to: { nodeId: to, bounds: relation.to.bounds, constraints: relation.to.constraints },
        constraints: relation.constraints,
      });
    }
  }
}
