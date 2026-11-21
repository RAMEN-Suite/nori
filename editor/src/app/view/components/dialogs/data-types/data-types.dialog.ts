import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { translateSignal, TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideArrowLeft, LucidePlus, LucideSave, LucideTrash } from '@lucide/angular';
import {
  DataTypes,
  type BuiltinType,
  type Constraint,
  type CreateDataTypeInput,
  type DataType,
  type DataTypeSuggestion,
} from '@ramen-suite/core/model';
import { Button, Input, Autocomplete, type AutocompleteOption } from '@sushi-kit/angular';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { NotificationService } from '../../../../services/interaction/notification.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../services/workspace/workspace.service';
import { builtinType } from '../../../../utils/value-rules';
import { descriptionValue, isDescriptionValid } from '../../../../utils/descriptions';
import { ScrollOverflowDirective } from '../../../../directives/scroll-overflow.directive';
import { DescriptionFieldComponent } from '../../shared/description-field/description-field.component';
import { ValueRulesComponent } from '../../shared/value-rules/value-rules.component';
import { ScrollHintsComponent } from '../../shared/scroll-hints/scroll-hints.component';
import { NotificationsComponent } from '../../shell/notifications/notifications.component';
import { ConfirmationDialog, type ConfirmationOptions } from '../confirmation/confirmation.dialog';

interface DataTypeDraft {
  readonly name: string;
  readonly description: string;
  readonly baseType: BuiltinType;
  readonly constraints: readonly Constraint[];
}

@Component({
  selector: 'nori-data-types-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [NotificationService],
  imports: [
    FormsModule,
    TranslocoDirective,
    Button,
    Input,
    Autocomplete,
    LucideArrowLeft,
    LucidePlus,
    LucideSave,
    LucideTrash,
    DescriptionFieldComponent,
    ValueRulesComponent,
    ScrollOverflowDirective,
    ScrollHintsComponent,
    NotificationsComponent,
  ],
  templateUrl: './data-types.dialog.html',
})
export class DataTypesDialog {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  protected readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly context: WorkspaceContext | null = this.workspace.context();
  protected readonly isListing: WritableSignal<boolean> = signal(true);
  protected readonly selection: WritableSignal<DataTypeSuggestion | null> = signal(null);
  protected readonly rulesEditor: Signal<ValueRulesComponent | undefined> = viewChild(ValueRulesComponent);
  private readonly builtinsLabel: Signal<string> = translateSignal('editor.dataTypes.builtins');
  protected readonly selectedType: Signal<DataType | undefined> = computed((): DataType | undefined => {
    const selected: DataTypeSuggestion | null = this.selection();
    return selected?.modelId ? this.findType(selected) : undefined;
  });
  protected readonly draft: WritableSignal<DataTypeDraft> = linkedSignal({
    source: this.selection,
    computation: (selected: DataTypeSuggestion | null): DataTypeDraft => {
      const type: DataType | undefined = selected?.modelId ? this.findType(selected) : undefined;
      return {
        name: selected?.name ?? '',
        description: type?.description ?? '',
        baseType: selected?.baseType ?? 'String',
        constraints: type?.constraints ?? [],
      };
    },
  });
  protected readonly canEdit: Signal<boolean> = computed(
    (): boolean =>
      this.workspace.queries.isEditable() &&
      (!this.selection() || this.selection()?.modelId === this.workspace.store.currentModel()?.id),
  );
  protected readonly groups: Signal<readonly { label: string; types: readonly DataTypeSuggestion[] }[]> = computed(
    (): readonly { label: string; types: readonly DataTypeSuggestion[] }[] => {
      const types: readonly DataTypeSuggestion[] = this.workspace.queries.dataTypeSuggestions();
      const models: Map<string | undefined, DataTypeSuggestion[]> = new Map();
      for (const type of types) models.set(type.modelId, [...(models.get(type.modelId) ?? []), type]);
      const current: string | undefined = this.workspace.store.currentModel()?.id;
      return [...models.entries()]
        .sort(([a], [b]): number => Number(b === current) - Number(a === current))
        .map(([id, items]): { label: string; types: readonly DataTypeSuggestion[] } => ({
          label: id
            ? (this.workspace.store.models().find((model): boolean => model.id === id)?.name ?? id)
            : this.builtinsLabel(),
          types: items,
        }));
    },
  );
  protected readonly baseTypes: readonly AutocompleteOption[] = Object.values(DataTypes).map(
    (type: BuiltinType): AutocompleteOption => ({ label: type, value: type }),
  );
  protected readonly hasNameConflict: Signal<boolean> = computed((): boolean =>
    this.workspace.queries
      .dataTypeSuggestions()
      .some((type: DataTypeSuggestion): boolean => type.name === this.draft().name.trim() && type.ref !== this.selection()?.ref),
  );
  protected readonly isValid: Signal<boolean> = computed(
    (): boolean =>
      this.canEdit() &&
      !!this.draft().name.trim() &&
      this.draft().name.trim().length <= 70 &&
      isDescriptionValid(this.draft().description) &&
      this.rulesEditor()?.isValid() !== false &&
      !this.hasNameConflict(),
  );

  private findType(selected: DataTypeSuggestion): DataType | undefined {
    return this.workspace.store
      .models()
      .find((model): boolean => model.id === selected.modelId)
      ?.classifiers.find((type): type is DataType => type.kind === 'DataType' && type.id === selected.dataTypeId);
  }

  protected choose(type: DataTypeSuggestion | null): void {
    this.selection.set(type);
    if (!type) this.draft.set({ name: '', description: '', baseType: 'String', constraints: [] });
    this.isListing.set(false);
  }

  protected update(patch: Partial<DataTypeDraft>): void {
    this.draft.update((draft: DataTypeDraft): DataTypeDraft => ({ ...draft, ...patch }));
  }

  protected changeBase(value: unknown): void {
    if (this.selection() || typeof value !== 'string') return;
    const baseType: BuiltinType | undefined = builtinType(value);
    if (baseType) this.update({ baseType, constraints: [] });
  }

  protected async save(): Promise<void> {
    if (!this.context || !this.workspace.isCurrent(this.context) || !this.isValid()) return;
    await this.dialogs.run(
      async (): Promise<void> => {
        const input: DataTypeDraft = this.draft();
        const values: CreateDataTypeInput = {
          ...input,
          name: input.name.trim(),
          description: descriptionValue(input.description),
        };
        const selected: DataTypeSuggestion | null = this.selection();
        if (selected)
          await this.workspace.actions.updateDataType(selected.dataTypeId, { ...values, constraints: [...input.constraints] });
        else await this.workspace.actions.createDataType(values);
        if (this.context && this.workspace.isCurrent(this.context)) this.isListing.set(true);
      },
      { closeOnSuccess: false },
    );
  }

  protected remove(): void {
    const selected: DataTypeSuggestion | null = this.selection();
    if (!this.context || !this.workspace.isCurrent(this.context) || !selected || !this.canEdit()) return;
    const options: ConfirmationOptions = {
      title: this.translations.translate('editor.dataTypes.remove'),
      message: { key: 'editor.dataTypes.confirmRemove', params: { name: selected.name } },
      buttons: [
        [{ label: this.translations.translate('common.cancel'), severity: 'neutral' }],
        [
          {
            label: this.translations.translate('editor.dataTypes.remove'),
            severity: 'error',
            click: async (): Promise<void> => {
              if (this.context && this.workspace.isCurrent(this.context))
                await this.workspace.actions.removeDataType(selected.dataTypeId);
            },
          },
        ],
      ],
    };
    this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });
  }
}
