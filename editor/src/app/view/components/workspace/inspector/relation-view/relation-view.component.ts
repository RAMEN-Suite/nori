import { ChangeDetectionStrategy, Component, computed, inject, type Signal } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LucideArrowDownToDot, LucideArrowUpFromDot, LucideInfo } from '@lucide/angular';
import { ModelRef, type Node, type Relation } from '@ramen-suite/core/model';
import { Button, Divider, List, ListItemTemplate, type ListTrackBy } from '@sushi-kit/angular';
import { TooltipDirective } from '../../../../../directives/tooltip.directive';
import { ScrollOverflowDirective } from '../../../../../directives/scroll-overflow.directive';
import { PropertyEditingService } from '../../../../../services/workspace/editing/property-editing.service';
import { ProjectService } from '../../../../../services/projects/project.service';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { ScrollHintsComponent } from '../../../shared/scroll-hints/scroll-hints.component';

import { DialogService } from '../../../../../services/interaction/dialog.service';
import { RelationEditDialog } from '../../../dialogs/relation-edit/relation-edit.dialog';

interface RelationEndpoint {
  readonly key: 'from' | 'to';
  readonly reference: string;
  readonly name: string;
  readonly cardinality: string;
  readonly colour: string;
}

@Component({
  selector: 'nori-relation-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoDirective,
    TooltipDirective,
    Button,
    Divider,
    LucideInfo,
    LucideArrowDownToDot,
    LucideArrowUpFromDot,
    List,
    ListItemTemplate,
    ScrollOverflowDirective,
    ScrollHintsComponent,
  ],
  templateUrl: './relation-view.component.html',
  styleUrl: './relation-view.component.scss',
})
export class RelationViewComponent {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly editing: PropertyEditingService = inject(PropertyEditingService);
  private readonly projects: ProjectService = inject(ProjectService);

  private readonly dialogs: DialogService = inject(DialogService);

  protected openDetails(): void {
    const relation: Relation | null = this.workspace.queries.currentRelation();
    if (!relation) return;
    this.dialogs.open(RelationEditDialog, {
      width: 'var(--nori-dialog-width-edit)',
      closeOnBackdrop: true,
      headerKey: 'editor.relationDetails',
      inputValues: { relation, editable: this.workspace.queries.isEditable() },
    });
  }

  protected readonly trackEndpoint: ListTrackBy<RelationEndpoint> = (_index: number, endpoint: RelationEndpoint): string =>
    endpoint.key;

  protected readonly endpoints: Signal<readonly RelationEndpoint[]> = computed((): readonly RelationEndpoint[] => {
    const relation: Relation | null = this.workspace.queries.currentRelation();
    return relation
      ? (['from', 'to'] as const).map((key): RelationEndpoint => ({
          key,
          colour: this.nodeColour(relation[key].nodeId),
          reference: relation[key].nodeId,
          name: this.workspace.queries.resolveNodeLabel(relation[key].nodeId),
          cardinality:
            relation[key].bounds.lowerBound === relation[key].bounds.upperBound
              ? String(relation[key].bounds.lowerBound)
              : `${relation[key].bounds.lowerBound}…${relation[key].bounds.upperBound === -1 ? '∞' : relation[key].bounds.upperBound}`,
        }))
      : [];
  });

  private nodeColour(reference: string): string {
    const node: Node | undefined = this.workspace.queries.resolveNode(reference);
    const key: string = ModelRef.localId(node?.superTypes[0] ?? node?.id ?? reference);
    return this.workspace.store.currentNodeColours()[key] ?? 'var(--color-base-content)';
  }

  protected async inspectNode(endpoint: RelationEndpoint): Promise<void> {
    const relation: Relation | null = this.workspace.queries.currentRelation();
    if (!relation) return;
    try {
      await this.editing.openRelationship(endpoint.reference, relation.id);
    } catch (error: unknown) {
      this.projects.reportError(error);
    }
  }
}
