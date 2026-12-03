import { inject, Injectable } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';
import {
  DiagnosticPath,
  ModelNames,
  ModelRef,
  type Classifier,
  type Diagnostic,
  type Model,
  type Node,
  type Relation,
} from '@ramen-suite/core/model';
import { RamenModelFormat, type AnnotationShape, type RamenModel } from '@ramen-suite/core/ramen';

import { FieldValidationError } from '../../../models/field-validation-error';
import { type ModelRecord } from '../../../models/model-record';
import { NameConflictError } from '../../../models/name-conflict-error';
import { WorkspaceStore } from '../../../states/workspace.store';
import { validationGuidance } from '../../../utils/validation-guidance';
import { ProjectService } from '../../projects/project.service';

const CLASSIFIER_NAME_MESSAGES: Readonly<Record<string, string>> = {
  CLASSIFIER_NAME_INVALID: 'editor.classifierNameInvalid',
  CLASSIFIER_NAME_DUPLICATE: 'editor.classifierNameTaken',
  NODE_NAME_DUPLICATE: 'editor.classifierNameTaken',
  DATATYPE_NAME_DUPLICATE: 'editor.classifierNameTaken',
  DATATYPE_NAME_RESERVED: 'editor.dataTypes.nameReserved',
};

/** Presents Core diagnostics and checks classifier names before commands mutate the model. */
@Injectable({ providedIn: 'root' })
export class WorkspaceValidationService {
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly store: WorkspaceStore = inject(WorkspaceStore);
  private readonly translations: TranslocoService = inject(TranslocoService);

  public validationError(issue: Diagnostic, models: readonly Model[]): Error {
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

  public validationReason(code: string): string {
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

  public requireAvailableNodeName(name: string, excludedId?: string): void {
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

  public usedNodeNames(excludedId?: string): ReadonlySet<string> {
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
}
