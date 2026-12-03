import { CDK_CONNECTED_OVERLAY_DEFAULT_CONFIG } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, inject, signal, type Signal, type WritableSignal } from '@angular/core';

import { TranslocoDirective } from '@jsverse/transloco';
import { LucideRotateCcw, LucideShuffle } from '@lucide/angular';
import { type Node } from '@ramen-suite/core/model';
import { Button, ColorPicker, List, ListItemTemplate, Popover, PopoverTrigger } from '@sushi-kit/angular';
import type * as IwanthueModule from 'iwanthue';

import { getDefaultNodeColours, FALLBACK_NODE_COLOUR } from '../../../../utils/node-colours';
import { ScrollOverflowDirective } from '../../../../directives/scroll-overflow.directive';
import { type NodeColours } from '../../../../models/model-record';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';
import { ScrollHintsComponent } from '../../shared/scroll-hints/scroll-hints.component';

/** Assigns canvas colours to nodes, manually or from a generated palette. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-node-colours-dialog',
  providers: [{ provide: CDK_CONNECTED_OVERLAY_DEFAULT_CONFIG, useValue: { usePopover: 'inline' } }],
  imports: [
    ScrollOverflowDirective,
    ScrollHintsComponent,
    ColorPicker,
    Popover,
    PopoverTrigger,
    Button,
    List,
    ListItemTemplate,
    TranslocoDirective,
    LucideRotateCcw,
    LucideShuffle,
  ],
  templateUrl: './node-colors.dialog.html',
  styleUrl: './node-colors.dialog.scss',
})
export class NodeColoursDialog {
  protected readonly fallbackColour: string = FALLBACK_NODE_COLOUR;
  protected readonly dialogs: DialogService = inject(DialogService);
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);

  protected readonly presetColours: readonly string[] = [
    '#6EBEF5',
    '#FC9C99',
    '#97B887',
    '#E4A175',
    '#F4A2D1',
    '#E6CE85',
    '#64C5BB',
    '#C8B9EF',
    '#C8BAA3',
    '#A5B9CA',
  ];
  private readonly recordId: string | null = this.workspace.store.currentModelRecord()?.modelId ?? null;
  private pendingColours: NodeColours | null = null;
  protected readonly colours: WritableSignal<NodeColours> = signal(structuredClone(this.workspace.store.currentNodeColours()));

  protected readonly nodes: Signal<readonly Node[]> = computed((): readonly Node[] =>
    this.workspace.queries.baseModel() ? this.workspace.queries.baseNodes() : this.workspace.queries.currentNodes(),
  );

  protected async handleGenerateColours(): Promise<void> {
    const nodes: readonly Node[] = this.nodes();

    if (!nodes.length) return;

    const { default: iwanthue }: typeof IwanthueModule = await import('iwanthue');
    const palette: string[] = iwanthue(nodes.length, { colorSpace: [0, 360, 25, 40, 68, 78] });

    await this.applyColours({
      ...this.colours(),
      ...Object.fromEntries(nodes.map((node: Node, index: number): [string, string] => [node.id, palette[index] ?? '#789cc2'])),
    });
  }

  protected async handleResetColours(): Promise<void> {
    await this.applyColours(getDefaultNodeColours(this.workspace.store.getModels()));
  }

  protected async handleColourChange(id: string, colour: string): Promise<void> {
    await this.applyColours({ ...this.colours(), [id]: colour });
  }

  private async applyColours(colours: NodeColours): Promise<void> {
    const recordId: string | null = this.recordId;

    if (!recordId || this.workspace.store.currentModelRecord()?.modelId !== recordId) return;

    const previous: NodeColours = this.colours();

    this.pendingColours = colours;
    this.colours.set(colours);
    this.workspace.store.setCurrentNodeColours(colours);

    if (this.dialogs.isPending()) return;

    await this.dialogs.run((): Promise<void> => this.persistColours(recordId, previous), { closeOnSuccess: false });
  }

  private async persistColours(recordId: string, saved: NodeColours): Promise<void> {
    try {
      while (this.pendingColours) {
        const colours: NodeColours = this.pendingColours;

        this.pendingColours = null;
        await this.workspace.actions.updateNodeColours(recordId, colours);
        saved = colours;
      }
    } catch (error: unknown) {
      this.pendingColours = null;
      this.colours.set(saved);

      if (this.workspace.store.currentModelRecord()?.modelId === recordId) {
        this.workspace.store.setCurrentNodeColours(saved);
      }

      throw error;
    }
  }
}
