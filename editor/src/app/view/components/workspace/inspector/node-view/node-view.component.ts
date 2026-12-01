import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LucideInfo } from '@lucide/angular';
import { Button } from '@sushi-kit/angular';
import { type Node } from '@ramen-suite/core/model';
import { TranslocoDirective } from '@jsverse/transloco';
import { DialogService } from '../../../../../services/interaction/dialog.service';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { NodeEditDialog } from '../../../dialogs/node-edit/node-edit.dialog';
import { NodeAttributesComponent } from './node-attributes/node-attributes.component';
import { NodeBasicsComponent } from './node-basics/node-basics.component';

/** Inspector summary of the selected node. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-node-view',
  imports: [LucideInfo, Button, TranslocoDirective, NodeBasicsComponent, NodeAttributesComponent],
  templateUrl: './node-view.component.html',
  styleUrl: './node-view.component.scss',
})
export class NodeViewComponent {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly dialogs: DialogService = inject(DialogService);

  protected openDetails(): void {
    const node: Node | null = this.workspace.queries.currentNode();
    const reference: string | null = this.workspace.store.currentNodeId();
    if (!node || !reference) return;
    const editable: boolean = this.workspace.queries.isNodeEditable();
    this.dialogs.open(NodeEditDialog, {
      width: 'var(--nori-dialog-width-edit)',
      closeOnBackdrop: true,
      headerKey: editable ? 'editor.editNode' : 'editor.nodeDetails',
      inputValues: { node, reference, editable },
    });
  }
}
