import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
  type InputSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { translateSignal, TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucidePlus, LucideSave, LucideTrash } from '@lucide/angular';
import {
  DataTypes,
  type BuiltinType,
  type Constraint,
  type CreateDataTypeInput,
  type DataType,
  type DataTypeSuggestion,
  type Model,
} from '@ramen-suite/core/model';
import { RamenModelFormat } from '@ramen-suite/core/ramen';
import { Button, Input, List, ListItemTemplate, Autocomplete, type AutocompleteOption } from '@sushi-kit/angular';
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
    List,
    ListItemTemplate,
    Autocomplete,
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
  styleUrl: './data-types.dialog.scss',
})
export class DataTypesDialog {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  protected readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly context: WorkspaceContext | null = this.workspace.context();
  public readonly modelId: InputSignal<string | undefined> = input<string>();
  private readonly model: Signal<Model | undefined | null> = computed(() =>
    this.modelId()
      ? this.workspace.store.models().find((model: Model): boolean => model.id === this.modelId())
      : this.workspace.store.currentModel(),
  );
  protected readonly isModelEditable: Signal<boolean> = computed((): boolean => RamenModelFormat.isDocument(this.model()));
  private readonly suggestions: Signal<readonly DataTypeSuggestion[]> = computed((): readonly DataTypeSuggestion[] => {
    const modelId: string | undefined = this.modelId();
    if (!modelId) return this.workspace.queries.dataTypeSuggestions();
    this.workspace.store.models();
    return this.workspace.store.getDraft(modelId).suggestDataTypes();
  });
  protected readonly selection: WritableSignal<DataTypeSuggestion | null> = linkedSignal({
    source: (): { types: readonly DataTypeSuggestion[]; modelId: string | undefined } => ({
      types: this.suggestions(),
      modelId: this.model()?.id,
    }),
    computation: ({ types, modelId }, previous): DataTypeSuggestion | null => {
      if (previous && previous.source.modelId === modelId) {
        if (!previous.value) return null;
        const reference: string = previous.value.ref;
        const retained: DataTypeSuggestion | undefined = types.find(
          (type: DataTypeSuggestion): boolean => type.ref === reference,
        );
        if (retained) return retained;
      }
      return (
        types.find((type: DataTypeSuggestion): boolean => type.modelId === modelId) ??
        types.find((type: DataTypeSuggestion): boolean => !!type.modelId) ??
        types[0] ??
        null
      );
    },
  });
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
    (): boolean => this.isModelEditable() && (!this.selection() || this.selection()?.modelId === this.model()?.id),
  );
  protected readonly groups: Signal<readonly { label: string; types: readonly DataTypeSuggestion[] }[]> = computed(
    (): readonly { label: string; types: readonly DataTypeSuggestion[] }[] => {
      const types: readonly DataTypeSuggestion[] = this.suggestions();
      const models: Map<string | undefined, DataTypeSuggestion[]> = new Map();
      for (const type of types) models.set(type.modelId, [...(models.get(type.modelId) ?? []), type]);
      const current: string | undefined = this.model()?.id;
      return [...models.entries()]
        .sort(([a], [b]): number => Number(b === current) - Number(a === current) || Number(!a) - Number(!b))
        .map(([id, items]): { label: string; types: readonly DataTypeSuggestion[] } => ({
          label: id
            ? (this.workspace.store.models().find((model): boolean => model.id === id)?.name ?? id)
            : this.builtinsLabel(),
          types: [...items].sort((a, b): number =>
            a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
          ),
        }));
    },
  );
  protected readonly trackType: (index: number, type: DataTypeSuggestion) => string = (
    _index: number,
    type: DataTypeSuggestion,
  ): string => type.ref;

  protected readonly baseTypes: readonly AutocompleteOption[] = Object.values(DataTypes).map(
    (type: BuiltinType): AutocompleteOption => ({ label: type, value: type }),
  );
  protected readonly hasNameConflict: Signal<boolean> = computed((): boolean =>
    this.suggestions().some(
      (type: DataTypeSuggestion): boolean => type.name === this.draft().name.trim() && type.ref !== this.selection()?.ref,
    ),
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
  }

  protected update(patch: Partial<DataTypeDraft>): void {
    this.draft.update((draft: DataTypeDraft): DataTypeDraft => ({ ...draft, ...patch }));
  }

  protected resetDraft(): void {
    const selected: DataTypeSuggestion | null = this.selection();
    if (!selected) {
      this.selection.set(
        this.suggestions().find((type: DataTypeSuggestion): boolean => type.modelId === this.model()?.id) ??
          this.suggestions()[0] ??
          null,
      );
      return;
    }
    const type: DataType | undefined = this.findType(selected);
    this.draft.set({
      name: selected.name,
      description: type?.description ?? '',
      baseType: selected.baseType,
      constraints: type?.constraints ?? [],
    });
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
        const modelId: string | undefined = this.modelId();
        const scope: [] | [string] = modelId ? [modelId] : [];
        if (selected)
          await this.workspace.actions.updateDataType(
            selected.dataTypeId,
            { ...values, constraints: [...input.constraints] },
            ...scope,
          );
        else {
          const created: DataType = await this.workspace.actions.createDataType(values, ...scope);
          this.selection.set(
            this.suggestions().find(
              (type: DataTypeSuggestion): boolean => type.dataTypeId === created.id && type.modelId === this.model()?.id,
            ) ?? null,
          );
        }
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
              if (this.context && this.workspace.isCurrent(this.context)) {
                const modelId: string | undefined = this.modelId();
                const scope: [] | [string] = modelId ? [modelId] : [];
                await this.workspace.actions.removeDataType(selected.dataTypeId, ...scope);
              }
            },
          },
        ],
      ],
    };
    this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });
  }
}
