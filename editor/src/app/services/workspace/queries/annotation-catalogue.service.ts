import { computed, inject, Injectable, type Signal } from '@angular/core';

import { ModelRef, type Model, type Node, type Relation } from '@ramen-suite/core/model';
import {
  RamenModelFormat,
  type AnnotationShape,
  type AnnotationShapeRelation,
  type AnnotationShapeSuggestion,
} from '@ramen-suite/core/ramen';

import { type ModelRecord } from '../../../models/model-record';
import { type NodeDefinition } from '../../../models/workspace-details';
import { groupBy } from '../../../utils/collections';
import { ProjectService } from '../../projects/project.service';
import { WorkspaceService } from '../workspace.service';

export interface ShapeEntry {
  readonly shape: AnnotationShape;
  readonly modelId: string;
  readonly levelIndex: number;
  readonly modelName: string;
}

export interface ShapeGroup {
  readonly modelId: string;
  readonly modelName: string;
  readonly levelIndex: number;
  readonly entries: readonly ShapeEntry[];
}

/** Resolves annotation definitions, repair entries and inherited groups independently of editor drafts. */
@Injectable({ providedIn: 'root' })
export class AnnotationCatalogueService {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly projects: ProjectService = inject(ProjectService);
  public readonly entries: Signal<readonly ShapeEntry[]> = computed((): readonly ShapeEntry[] => {
    const nodeId: string | null = this.workspace.store.currentNodeId();

    if (!nodeId) return [];

    if (!this.workspace.queries.validation()?.valid) return this.shapesForRepair();

    const models: readonly Model[] = this.workspace.store.models();

    return this.workspace.store
      .getDraft()
      .suggestAnnotationShapes(nodeId)
      .flatMap((suggestion: AnnotationShapeSuggestion): ShapeEntry[] => {
        const model: Model | undefined = models.find((item: Model): boolean => item.id === suggestion.modelId);
        const shape: AnnotationShape | undefined =
          model && RamenModelFormat.isDocument(model)
            ? model.annotations.find((item: AnnotationShape): boolean => item.id === suggestion.annotationId)
            : undefined;

        return shape
          ? [
              {
                shape,
                modelId: suggestion.modelId,
                levelIndex: this.projects.recordsByModelId().get(suggestion.modelId)?.levelIndex ?? 0,
                modelName: model?.name ?? '',
              },
            ]
          : [];
      })
      .sort((left: ShapeEntry, right: ShapeEntry): number =>
        left.shape.type.localeCompare(right.shape.type, undefined, { sensitivity: 'base', numeric: true }),
      );
  });

  public groups(entries: readonly ShapeEntry[]): readonly ShapeGroup[] {
    const groups: ShapeGroup[] = [...groupBy(entries, (entry: ShapeEntry): string => entry.modelId)].map(
      ([modelId, entries]: [string, readonly ShapeEntry[]]): ShapeGroup => ({
        modelId,
        modelName: entries[0]?.modelName ?? '',
        levelIndex: entries[0]?.levelIndex ?? 0,
        entries,
      }),
    );
    const model: Model | null = this.workspace.store.currentModel();

    if (model && !groups.some((group: ShapeGroup): boolean => group.modelId === model.id)) {
      groups.push({
        modelId: model.id,
        modelName: model.name,
        levelIndex: this.projects.recordsByModelId().get(model.id)?.levelIndex ?? 0,
        entries: [],
      });
    }

    return groups.sort((left: ShapeGroup, right: ShapeGroup): number => left.levelIndex - right.levelIndex);
  }

  private shapesForRepair(): readonly ShapeEntry[] {
    const node: Node | null = this.workspace.queries.currentNode();
    const modelId: string | undefined = this.workspace.queries.nodeOwner()?.gmodel.id;

    if (!node || !modelId) return [];

    const owners: readonly NodeDefinition[] = [{ modelId, node }, ...this.workspace.queries.currentNodeChain()];

    return owners.flatMap((owner: NodeDefinition): ShapeEntry[] => {
      const record: ModelRecord | undefined = this.projects.recordsByModelId().get(owner.modelId);
      const model: Model | undefined = this.workspace.store.models().find((item: Model): boolean => item.id === owner.modelId);

      if (!record || !model || !RamenModelFormat.isDocument(model)) return [];

      return model.annotations
        .filter((shape: AnnotationShape): boolean => shape.annotationId === owner.node.id)
        .map((shape: AnnotationShape): ShapeEntry => ({
          shape,
          modelId: model.id,
          modelName: model.name,
          levelIndex: record.levelIndex,
        }));
    });
  }

  public ruleRelations(modelId: string, rule: AnnotationShapeRelation): readonly Relation[] {
    return rule.relationIds.flatMap((ref: string): Relation[] => {
      const qualified: string = ModelRef.isQualified(ref) ? ref : ModelRef.qualify(modelId, ref);
      const relation: Relation | undefined = this.workspace.store.getDraft().getRelation(qualified);

      if (!relation) return [];

      const ownerId: string = ModelRef.splitQualified(qualified).modelId;

      return [
        {
          ...relation,
          id: qualified,
          from: { ...relation.from, nodeId: this.qualify(relation.from.nodeId, ownerId) },
          to: { ...relation.to, nodeId: this.qualify(relation.to.nodeId, ownerId) },
        },
      ];
    });
  }

  private qualify(ref: string, modelId: string): string {
    return ModelRef.isQualified(ref) ? ref : ModelRef.qualify(modelId, ref);
  }
}
