import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  viewChild,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
} from '@angular/core';

import { TranslocoDirective } from '@jsverse/transloco';
import { LucideMousePointer2, LucidePlus } from '@lucide/angular';
import { ModelRef, type Model, type Node, type NodeSuggestion } from '@ramen-suite/core/model';
import { Button } from '@sushi-kit/angular';

import { DialogService, type DialogRef } from '../../../../services/interaction/dialog.service';
import { NodeEditingService } from '../../../../services/workspace/editing/node-editing.service';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';
import { NodeColoursDialog } from '../../dialogs/node-colors/node-colors.dialog';
import { GraphComponent } from './graph/graph.component';
import { type GraphImageFormat } from './graph/graph.image-export';
import {
  DEFAULT_GRAPH_LAYOUT_SETTINGS,
  DEFAULT_GRAPH_PADDING,
  type GraphLayoutSettings,
  type GraphPadding,
} from './graph/graph.types';
import { areGraphsEqual, buildVisibleModelGraph, type GraphData } from './graph/model-graph';

/** Hosts the main graph canvas and forwards tool bar commands to it. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-graph-view',
  imports: [GraphComponent, Button, TranslocoDirective, LucideMousePointer2, LucidePlus],
  templateUrl: './graph-view.component.html',
})
export class GraphViewComponent {
  protected readonly nodeEditing: NodeEditingService = inject(NodeEditingService);
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly dialogs: DialogService = inject(DialogService);

  public readonly canvasPadding: InputSignal<GraphPadding> = input<GraphPadding>(DEFAULT_GRAPH_PADDING);
  public readonly nodeSelected: OutputEmitterRef<void> = output();

  private readonly graph: Signal<GraphComponent | undefined> = viewChild(GraphComponent);

  private dialogRef: DialogRef | null = null;

  protected readonly settings: Signal<GraphLayoutSettings> = computed((): GraphLayoutSettings => ({
    ...DEFAULT_GRAPH_LAYOUT_SETTINGS,
    padding: this.canvasPadding(),
  }));
  protected readonly graphData: Signal<GraphData> = computed(
    (): GraphData => {
      const model: Model | null = this.workspace.store.currentModel();
      const visible: readonly string[] = this.workspace.store.currentModelRecord()?.view?.visibleNodeRefs ?? [];
      const permitted: ReadonlySet<string> = new Set(
        this.workspace.queries.nodeSuggestions().map((node: NodeSuggestion): string => node.ref),
      );

      return buildVisibleModelGraph(model, this.workspace.store.getModels(), visible, permitted);
    },
    { equal: areGraphsEqual },
  );
  protected readonly startingNodes: Signal<readonly { name: string; ref: string }[]> = computed(
    (): { name: string; ref: string }[] => {
      const model: Model | null = this.workspace.queries.baseModel();

      if (!model) return [];

      return this.workspace.queries
        .baseNodes()
        .map((node: Node): { name: string; ref: string } => ({ name: node.name, ref: ModelRef.qualify(model.id, node.id) }));
    },
  );

  public constructor() {
    this.destroyRef.onDestroy((): void => {
      this.dialogRef?.close();
      this.dialogRef = null;
    });
  }

  public handleOpenColoursDialog(): void {
    this.dialogRef?.close();
    this.dialogRef = this.dialogs.open(NodeColoursDialog, {
      closeOnBackdrop: true,
      size: 'compact',
      headerKey: 'editor.adjustNodeColours',
    });
  }

  public handleLayoutReset(): void {
    this.graph()?.resetView();
  }

  public handleFitView(): void {
    this.graph()?.fitView();
  }

  public handleExportImage(format: GraphImageFormat): void {
    void this.graph()?.exportImage(format);
  }
}
