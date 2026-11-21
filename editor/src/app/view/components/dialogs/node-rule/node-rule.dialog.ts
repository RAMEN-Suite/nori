import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  type InputSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { FormsModule } from '@angular/forms';
import { type AttributeInfo, type Constraint } from '@ramen-suite/core/model';
import { Autocomplete, Button, type AutocompleteOption } from '@sushi-kit/angular';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../services/workspace/workspace.service';
import { dependencyRule, propertyDependency, propertyReference } from '../../../../utils/node-rules';

@Component({
  selector: 'nori-node-rule-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslocoDirective, Autocomplete, Button],
  templateUrl: './node-rule.dialog.html',
})
export class NodeRuleDialog {
  protected readonly dialogs: DialogService = inject(DialogService);
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly context: WorkspaceContext | null = this.workspace.context();
  private readonly nodeId: string | null = this.workspace.store.currentNodeId();
  public readonly rule: InputSignal<Constraint | undefined> = input<Constraint>();
  protected readonly from: WritableSignal<string> = linkedSignal((): string => {
    const rule: Constraint | undefined = this.rule();
    return rule ? (propertyDependency(rule)?.from ?? '') : '';
  });
  protected readonly to: WritableSignal<string> = linkedSignal((): string => {
    const rule: Constraint | undefined = this.rule();
    return rule ? (propertyDependency(rule)?.to ?? '') : '';
  });
  protected readonly properties: Signal<readonly AttributeInfo[]> = computed((): readonly AttributeInfo[] =>
    this.workspace.queries.validation()?.valid && this.nodeId ? this.workspace.store.getDraft().getAttributes(this.nodeId) : [],
  );
  protected readonly options: Signal<readonly AutocompleteOption[]> = computed((): readonly AutocompleteOption[] =>
    this.properties()
      .map((property: AttributeInfo): AutocompleteOption => ({ label: property.name, value: propertyReference(property) }))
      .sort((a: AutocompleteOption, b: AutocompleteOption): number => a.label.localeCompare(b.label)),
  );
  protected readonly targetOptions: Signal<readonly AutocompleteOption[]> = computed((): readonly AutocompleteOption[] =>
    this.options().filter((option: AutocompleteOption): boolean => option.value !== this.from()),
  );
  protected readonly canSave: Signal<boolean> = computed(
    (): boolean =>
      !!this.from() &&
      !!this.to() &&
      this.from() !== this.to() &&
      this.options().some((option: AutocompleteOption): boolean => option.value === this.from()) &&
      this.options().some((option: AutocompleteOption): boolean => option.value === this.to()),
  );

  protected select(side: 'from' | 'to', value: unknown): void {
    if (typeof value !== 'string' || !this.options().some((option: AutocompleteOption): boolean => option.value === value))
      return;
    (side === 'from' ? this.from : this.to).set(value);
    if (this.from() === this.to()) this.to.set('');
  }

  protected async save(): Promise<void> {
    if (!this.context || !this.workspace.isCurrent(this.context) || !this.nodeId || !this.canSave()) return;
    const nodeId: string = this.nodeId;
    const from: AttributeInfo | undefined = this.properties().find(
      (property: AttributeInfo): boolean => propertyReference(property) === this.from(),
    );
    const to: AttributeInfo | undefined = this.properties().find(
      (property: AttributeInfo): boolean => propertyReference(property) === this.to(),
    );
    if (!from || !to) return;
    const rule: Constraint = dependencyRule(
      from,
      to,
      this.translations.translate('editor.nodeRules.summary', { from: from.name, to: to.name }),
      this.rule(),
    );
    await this.dialogs.run(async (): Promise<void> => {
      const rules: readonly Constraint[] = this.workspace.queries.currentNode()?.constraints ?? [];
      await this.workspace.actions.updateNode(nodeId, {
        constraints: this.rule()
          ? rules.map((item: Constraint): Constraint => (item.id === rule.id ? rule : item))
          : [...rules, rule],
      });
    });
  }
}
