import { inject, Injectable } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';
import { ModelNames, ModelRef, type Classifier, type Model, type Node, type Relation } from '@ramen-suite/core/model';
import { type AnnotationShape, type RamenModel } from '@ramen-suite/core/ramen';

import { FieldValidationError } from '../../../models/field-validation-error';
import { type ModelRecord } from '../../../models/model-record';
import { NameConflictError } from '../../../models/name-conflict-error';
import { WorkspaceStore } from '../../../states/workspace.store';
import { ProjectService } from '../../projects/project.service';

/** Checks classifier-name availability in the visible model before commands mutate it. */
@Injectable({ providedIn: 'root' })
export class ClassifierNamesService {
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly store: WorkspaceStore = inject(WorkspaceStore);
  private readonly translations: TranslocoService = inject(TranslocoService);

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
