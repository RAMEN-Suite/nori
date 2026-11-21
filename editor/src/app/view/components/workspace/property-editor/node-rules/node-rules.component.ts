import { ChangeDetectionStrategy, Component, computed, inject, type Signal } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucidePlus, LucidePencil, LucideTrash } from '@lucide/angular';
import { type Constraint, type Node } from '@ramen-suite/core/model';
import { Button } from '@sushi-kit/angular';
import { WorkspaceService, type WorkspaceContext } from '../../../../../services/workspace/workspace.service';
import { DialogService } from '../../../../../services/interaction/dialog.service';
import { propertyDependency } from '../../../../../utils/node-rules';
import { ScrollOverflowDirective } from '../../../../../directives/scroll-overflow.directive';
import { IconTooltipDirective } from '../../../../../directives/tooltip.directive';
import { ScrollHintsComponent } from '../../../shared/scroll-hints/scroll-hints.component';
import { NodeRuleDialog } from '../../../dialogs/node-rule/node-rule.dialog';
import { ConfirmationDialog, type ConfirmationOptions } from '../../../dialogs/confirmation/confirmation.dialog';

@Component({
  selector: 'nori-node-rules',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoDirective,
    Button,
    LucidePlus,
    LucidePencil,
    LucideTrash,
    ScrollOverflowDirective,
    IconTooltipDirective,
    ScrollHintsComponent,
  ],
  host: { class: 'nori-scroll-frame flex h-full min-h-0 flex-col' },
  templateUrl: './node-rules.component.html',
})
export class NodeRulesComponent {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  protected readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  protected readonly rules: Signal<readonly Constraint[]> = computed(
    (): readonly Constraint[] => this.workspace.queries.currentNode()?.constraints ?? [],
  );
  protected readonly inherited: Signal<readonly { key: string; rule: Constraint; source: string }[]> = computed(
    (): readonly { key: string; rule: Constraint; source: string }[] =>
      this.workspace.queries
        .currentNodeChain()
        .filter((item): boolean => item.node.id !== this.workspace.queries.currentNode()?.id)
        .flatMap((item): { key: string; rule: Constraint; source: string }[] =>
          (item.node.constraints ?? []).map((rule: Constraint): { key: string; rule: Constraint; source: string } => ({
            key: item.modelId + '/' + rule.id,
            rule,
            source: item.node.name,
          })),
        ),
  );
  protected readonly canAdd: Signal<boolean> = computed(
    (): boolean =>
      this.workspace.queries.isNodeEditable() &&
      this.workspace.queries.validation()?.valid === true &&
      this.workspace.store.getDraft().getAttributes(this.workspace.store.currentNodeId() ?? '').length >= 2,
  );
  protected readonly isDependency: typeof propertyDependency = propertyDependency;

  protected edit(rule?: Constraint): void {
    if (!this.workspace.queries.isNodeEditable()) return;
    this.dialogs.open(NodeRuleDialog, {
      size: 'form',
      headerKey: rule ? 'editor.nodeRules.editTitle' : 'editor.nodeRules.createTitle',
      inputValues: { rule },
    });
  }

  protected remove(rule: Constraint): void {
    const context: WorkspaceContext | null = this.workspace.context();
    const node: Node | null = this.workspace.queries.currentNode();
    if (!context || !node || !this.workspace.queries.isNodeEditable()) return;
    const options: ConfirmationOptions = {
      title: this.translations.translate('editor.nodeRules.remove'),
      message: { key: 'editor.nodeRules.confirmRemove', params: { name: rule.name } },
      buttons: [
        [{ label: this.translations.translate('common.cancel'), severity: 'neutral' }],
        [
          {
            label: this.translations.translate('editor.nodeRules.remove'),
            severity: 'error',
            click: async (): Promise<void> => {
              if (!this.workspace.isCurrent(context)) return;
              const rules: readonly Constraint[] = this.workspace.queries.currentNode()?.constraints ?? [];
              await this.workspace.actions.updateNode(node.id, {
                constraints: rules.filter((item: Constraint): boolean => item.id !== rule.id),
              });
            },
          },
        ],
      ],
    };
    this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });
  }
}
