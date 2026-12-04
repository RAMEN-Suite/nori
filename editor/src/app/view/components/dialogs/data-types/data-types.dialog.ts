import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
  type ElementRef,
  type InputSignal,
  type OnDestroy,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { translateSignal, TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import {
  LucideArrowRightLeft,
  LucideChevronRight,
  LucideEraser,
  LucideLayers,
  LucidePlus,
  LucideShapes,
  LucideSlidersHorizontal,
  LucideTrash,
  LucideX,
} from '@lucide/angular';
import {
  DataTypes,
  ModelNames,
  type BuiltinType,
  type Classifier,
  type Constraint,
  type DataType,
  type DataTypeSuggestion,
  type Diagnostic,
  type Literal,
  type Model,
} from '@ramen-suite/core/model';
import { RamenModelFormat } from '@ramen-suite/core/ramen';
import {
  Accordion,
  AccordionActionsTemplate,
  AccordionHeaderTemplate,
  AccordionIndicatorTemplate,
  AccordionItem,
  Button,
  Card,
  Dialog,
  DialogBody,
  DialogHeader,
  Input,
  List,
  ListItemTemplate,
  Select,
  type SelectOption,
} from '@sushi-kit/angular';

import { type ConfirmationMessage } from '../../../../models/confirmation-message';
import { FieldValidationError } from '../../../../models/field-validation-error';
import { DialogService, type OpenDialog } from '../../../../services/interaction/dialog.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../services/workspace/workspace.service';
import { ApplicationState } from '../../../../states/application.state';
import { catalogueDataTypes } from '../../../../utils/data-type-catalogue';
import {
  planDataTypeBaseChange,
  planDataTypeRemoval,
  type DataTypeBaseChangePlan,
  type DataTypeRemovalPlan,
} from '../../../../utils/data-type-removal';
import { descriptionValue, isDescriptionValid } from '../../../../utils/descriptions';
import { errorMessage } from '../../../../utils/error-message';
import { availableName } from '../../../../utils/model-names';
import { type AffectedProperty } from '../../../../utils/removal-summary';
import { validationGuidance, type DiagnosticFormatter } from '../../../../utils/validation-guidance';
import { builtinType } from '../../../../utils/value-rules';
import { DataTypeIconComponent } from '../../shared/data-type-icon/data-type-icon.component';
import { DescriptionFieldComponent } from '../../shared/description-field/description-field.component';
import { FormatRulesComponent } from '../../shared/format-rules/format-rules.component';
import { SettingsHeadingDirective } from '../../shared/settings-layout/settings-heading.directive';
import { SettingsLayoutComponent, SettingsSidebarDirective } from '../../shared/settings-layout/settings-layout.component';
import { SettingsPageComponent } from '../../shared/settings-layout/settings-page.component';
import { LiteralListComponent } from '../../shared/literal-list/literal-list.component';
import { ValueRulesComponent } from '../../shared/value-rules/value-rules.component';
import { ConfirmationContentComponent } from '../confirmation/confirmation-content/confirmation-content.component';

/** Pause after the last edit before data type changes are saved. */
const AUTOSAVE_DELAY_MS: number = 300;

interface DataTypeGroup {
  readonly id: string;
  readonly label: string;
  readonly types: readonly DataTypeSuggestion[];
  readonly editable: boolean;
}

interface DataTypeDraft {
  readonly name: string;
  readonly description: string;
  readonly baseType: BuiltinType;
  readonly constraints: readonly Constraint[];
  readonly literals: readonly Literal[];
}

/** Manages a level's data types, their value rules and removals. */
@Component({
  selector: 'nori-data-types-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Accordion,
    AccordionHeaderTemplate,
    AccordionActionsTemplate,
    AccordionIndicatorTemplate,
    AccordionItem,
    Dialog,
    DialogHeader,
    DialogBody,
    DataTypeIconComponent,
    LucideArrowRightLeft,
    LucideChevronRight,
    FormsModule,
    TranslocoDirective,
    Button,
    Input,
    List,
    ListItemTemplate,
    Select,
    FormatRulesComponent,
    Card,
    LucideLayers,
    LucideShapes,
    LucideSlidersHorizontal,
    LucidePlus,
    LucideTrash,
    LucideEraser,
    LucideX,
    DescriptionFieldComponent,
    ValueRulesComponent,
    LiteralListComponent,
    SettingsLayoutComponent,
    SettingsSidebarDirective,
    SettingsPageComponent,
    SettingsHeadingDirective,
    ConfirmationContentComponent,
  ],
  templateUrl: './data-types.dialog.html',
  styleUrl: './data-types.dialog.scss',
})
export class DataTypesDialog implements OnDestroy {
  protected readonly appearance: ApplicationState = inject(ApplicationState);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly saveNameError: WritableSignal<{ ref: string; name: string; message: string } | null> = signal(null);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly injector: Injector = inject(Injector);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private saveQueue: Promise<void> = Promise.resolve();
  private readonly latestDrafts: Map<string, string> = new Map();
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  protected readonly dialogs: DialogService = inject(DialogService);
  private readonly context: WorkspaceContext | null = this.workspace.context();
  protected readonly confirmationPositionReady: WritableSignal<boolean> = signal(false);
  public readonly typeRef: InputSignal<string | undefined> = input<string>();
  public readonly modelId: InputSignal<string | undefined> = input<string>();
  private readonly initialModel: Signal<Model | undefined | null> = computed((): Model | null | undefined =>
    this.modelId()
      ? this.workspace.store.models().find((model: Model): boolean => model.id === this.modelId())
      : this.workspace.store.currentModel(),
  );
  private readonly initialModelId: Signal<string | undefined> = computed((): string | undefined => this.initialModel()?.id);
  private readonly suggestions: Signal<readonly DataTypeSuggestion[]> = computed((): readonly DataTypeSuggestion[] =>
    catalogueDataTypes(this.workspace.store.models()),
  );
  protected readonly collapsedGroups: WritableSignal<ReadonlySet<string>> = signal<ReadonlySet<string>>(new Set());
  protected readonly removalTarget: WritableSignal<DataTypeSuggestion | null> = signal<DataTypeSuggestion | null>(null);
  protected readonly removalPlan: Signal<DataTypeRemovalPlan | null> = computed((): DataTypeRemovalPlan | null => {
    const target: DataTypeSuggestion | null = this.removalTarget();

    if (!target || !this.suggestions().some((type: DataTypeSuggestion): boolean => type.ref === target.ref)) return null;

    const plan: DataTypeRemovalPlan = this.previewRemoval(target);

    return { ...plan, properties: this.withLocations(plan.properties) };
  });
  protected readonly selection: WritableSignal<DataTypeSuggestion | null> = linkedSignal({
    source: (): { types: readonly DataTypeSuggestion[]; modelId: string | undefined; typeRef: string | undefined } => ({
      types: this.suggestions(),
      modelId: this.initialModel()?.id,
      typeRef: this.typeRef(),
    }),
    computation: (
      {
        types,
        modelId,
        typeRef,
      }: NoInfer<{ types: readonly DataTypeSuggestion[]; modelId: string | undefined; typeRef: string | undefined }>,
      previous:
        | {
            source: NoInfer<{ types: readonly DataTypeSuggestion[]; modelId: string | undefined; typeRef: string | undefined }>;
            value: NoInfer<DataTypeSuggestion | null>;
          }
        | undefined,
    ): DataTypeSuggestion | null => {
      if (previous && previous.source.modelId === modelId && previous.source.typeRef === typeRef) {
        if (!previous.value) return null;

        const reference: string = previous.value.ref;
        const retained: DataTypeSuggestion | undefined = types.find(
          (type: DataTypeSuggestion): boolean => type.ref === reference,
        );

        if (retained) return retained;
      }

      return (
        types.find(
          (type: DataTypeSuggestion): boolean =>
            type.ref === typeRef || (type.modelId === modelId && type.dataTypeId === typeRef),
        ) ??
        types.find((type: DataTypeSuggestion): boolean => type.modelId === modelId) ??
        types.find((type: DataTypeSuggestion): boolean => !!type.modelId) ??
        types[0] ??
        null
      );
    },
  });
  private readonly model: Signal<Model | undefined> = computed((): Model | undefined => {
    const id: string | undefined = this.selection()?.modelId ?? this.initialModelId();

    return this.workspace.store.models().find((model: Model): boolean => model.id === id);
  });
  protected readonly isModelEditable: Signal<boolean> = computed((): boolean => RamenModelFormat.isDocument(this.model()));
  protected readonly valueRulesValid: WritableSignal<boolean> = signal(true);
  private readonly nameInput: Signal<ElementRef<HTMLInputElement> | undefined> =
    viewChild<ElementRef<HTMLInputElement>>('typeName');
  private readonly unnamedLabel: Signal<string> = translateSignal('editor.dataTypes.unnamed');
  private readonly builtinsLabel: Signal<string> = translateSignal('editor.dataTypes.builtins');
  protected readonly selectedType: Signal<DataType | undefined> = computed((): DataType | undefined => {
    const selected: DataTypeSuggestion | null = this.selection();

    return selected?.modelId ? this.findType(selected) : undefined;
  });
  protected readonly draft: WritableSignal<DataTypeDraft> = linkedSignal({
    source: (): { selected: DataTypeSuggestion | null; type: DataType | undefined } => ({
      selected: this.selection(),
      type: this.selectedType(),
    }),
    computation: (
      source: NoInfer<{ selected: DataTypeSuggestion | null; type: DataType | undefined }>,
      previous:
        | { source: NoInfer<{ selected: DataTypeSuggestion | null; type: DataType | undefined }>; value: NoInfer<DataTypeDraft> }
        | undefined,
    ): DataTypeDraft => {
      if (
        previous &&
        previous.source.selected?.ref === source.selected?.ref &&
        this.snapshot(previous.value) !== this.snapshot(this.typeDraft(previous.source.selected, previous.source.type))
      )
        return previous.value;

      return this.typeDraft(source.selected, source.type);
    },
  });
  protected readonly canEdit: Signal<boolean> = computed(
    (): boolean => this.isModelEditable() && (!this.selection() || !!this.selection()?.modelId),
  );
  protected readonly groups: Signal<readonly DataTypeGroup[]> = computed((): readonly DataTypeGroup[] => {
    const types: readonly DataTypeSuggestion[] = this.suggestions();

    return [
      ...[...this.workspace.store.models()].reverse().map((model: Model): DataTypeGroup => ({
        id: model.id,
        label: model.name,
        editable: RamenModelFormat.isDocument(model),
        types: types
          .filter((type: DataTypeSuggestion): boolean => type.modelId === model.id)
          .sort((a: DataTypeSuggestion, b: DataTypeSuggestion): number => a.name.localeCompare(b.name)),
      })),
      {
        id: 'builtins',
        label: this.builtinsLabel(),
        editable: false,
        types: types
          .filter((type: DataTypeSuggestion): boolean => !type.modelId)
          .sort((a: DataTypeSuggestion, b: DataTypeSuggestion): number => a.name.localeCompare(b.name)),
      },
    ];
  });

  protected readonly definitionFields: readonly string[] = ['name', 'baseType', 'description'];
  protected readonly baseTypes: readonly SelectOption[] = Object.values(DataTypes).map((type: BuiltinType): SelectOption => ({
    label: type,
    value: type,
  }));
  protected readonly nameError: Signal<string | null> = computed((): string | null => {
    if (!this.canEdit()) return null;

    const name: string = ModelNames.normaliseClassifierName(this.draft().name.trim());

    if (!name) return this.translations.translate('editor.dataTypes.nameRequired');

    if (!ModelNames.isClassifierName(name)) return this.translations.translate('editor.classifierNameInvalid');

    if (
      Object.values(DataTypes).some(
        (type: 'String' | 'Boolean' | 'Integer' | 'Float' | 'Object'): boolean =>
          ModelNames.foldClassifierName(type) === ModelNames.foldClassifierName(name),
      )
    )
      return this.translations.translate('editor.dataTypes.nameReserved');

    if (
      this.model()?.classifiers.some(
        (item: Classifier): boolean =>
          item.id !== this.selection()?.dataTypeId && ModelNames.normaliseClassifierName(item.name) === name,
      )
    )
      return this.translations.translate('editor.classifierNameTaken');

    const issue: { ref: string; name: string; message: string } | null = this.saveNameError();

    return issue?.ref === this.selection()?.ref && issue?.name === this.draft().name.trim() ? issue.message : null;
  });
  protected readonly isValid: Signal<boolean> = computed(
    (): boolean => this.canEdit() && !this.nameError() && isDescriptionValid(this.draft().description) && this.valueRulesValid(),
  );

  protected readonly canChangeBase: Signal<boolean> = computed(
    (): boolean => this.canEdit() && !!this.selection()?.modelId && !this.dialogs.isPending(),
  );
  protected readonly baseChange: WritableSignal<BuiltinType | null> = signal(null);
  protected readonly baseValue: WritableSignal<BuiltinType> = linkedSignal((): BuiltinType => this.draft().baseType);
  protected readonly baseChangePlan: Signal<DataTypeBaseChangePlan | null> = computed((): DataTypeBaseChangePlan | null => {
    const baseType: BuiltinType | null = this.baseChange();
    const target: DataTypeSuggestion | null = this.selection();

    if (!baseType || !target?.modelId) return null;

    const plan: DataTypeBaseChangePlan = this.previewBaseChange(target, baseType);

    return { ...plan, properties: this.withLocations(plan.properties) };
  });
  protected readonly baseChangeMessage: Signal<ConfirmationMessage | null> = computed((): ConfirmationMessage | null => {
    const type: BuiltinType | null = this.baseChange();
    const draft: DataTypeDraft = this.draft();

    if (!type) return null;

    return {
      key:
        draft.constraints.length || draft.literals.length
          ? 'editor.dataTypes.confirmBaseChange'
          : 'editor.dataTypes.confirmBaseChangeProperties',
      params: { name: draft.name.trim(), type },
    };
  });
  private readonly describeDiagnostic: DiagnosticFormatter = (issue: Diagnostic): string =>
    this.translations.translate(`validation.guidance.${validationGuidance(issue.code)}.description`);
  protected readonly trackType: (index: number, type: DataTypeSuggestion) => string = (
    _index: number,
    type: DataTypeSuggestion,
  ): string => type.ref;

  public constructor() {
    effect((): void => {
      const key: string | null = this.confirmationKey();

      this.confirmationPositionReady.set(false);

      if (!key) return;

      afterNextRender(
        (): void => {
          if (this.confirmationKey() === key) this.confirmationPositionReady.set(true);
        },
        { injector: this.injector },
      );
    });
  }

  private confirmationKey(): string | null {
    const base: BuiltinType | null = this.baseChange();

    return this.removalTarget()?.ref ?? (base ? `base:${base}` : null);
  }

  public ngOnDestroy(): void {
    this.flushChanges();
  }

  private typeDraft(selected: DataTypeSuggestion | null, type?: DataType): DataTypeDraft {
    return {
      name: selected?.name ?? '',
      description: type?.description ?? '',
      baseType: selected?.baseType ?? 'String',
      constraints: type?.constraints ?? [],
      literals: type?.literals ?? [],
    };
  }

  private snapshot(draft: DataTypeDraft): string {
    return JSON.stringify({ ...draft, name: draft.name.trim(), description: descriptionValue(draft.description) });
  }

  private findType(selected: DataTypeSuggestion): DataType | undefined {
    return this.workspace.store
      .models()
      .find((model: Model): boolean => model.id === selected.modelId)
      ?.classifiers.find((type: Classifier): type is DataType => type.kind === 'DataType' && type.id === selected.dataTypeId);
  }

  protected async create(modelId: string): Promise<void> {
    if (!this.groups().some((group: DataTypeGroup): boolean => group.id === modelId && group.editable)) return;

    this.flushChanges();
    await this.saveQueue;

    if (!this.context || !this.workspace.isCurrent(this.context)) return;

    await this.dialogs.run(
      async (): Promise<void> => {
        const created: DataType = await this.workspace.actions.createDataType(
          { name: this.availableTypeName(modelId), baseType: 'String' },
          modelId,
        );

        this.expandGroup(modelId, [modelId]);
        const selected: DataTypeSuggestion | undefined = this.suggestions().find(
          (type: DataTypeSuggestion): boolean => type.dataTypeId === created.id && type.modelId === modelId,
        );

        if (selected) this.choose(selected);
      },
      { closeOnSuccess: false },
    );
    afterNextRender(
      (): void => {
        this.nameInput()?.nativeElement.focus();
        this.nameInput()?.nativeElement.select();
      },
      { injector: this.injector },
    );
  }

  protected expandGroup(id: string, values: readonly string[]): void {
    this.collapsedGroups.update((groups: ReadonlySet<string>): ReadonlySet<string> => {
      const next: Set<string> = new Set(groups);

      if (values.includes(id)) next.delete(id);
      else next.add(id);

      return next;
    });
  }

  protected choose(type: DataTypeSuggestion): void {
    this.flushChanges();
    this.valueRulesValid.set(true);
    this.selection.set(type);
  }

  private availableTypeName(modelId: string): string {
    const base: string = ModelNames.toPascalName(this.unnamedLabel());
    const names: ReadonlySet<string> = new Set([
      ...this.suggestions().map((type: DataTypeSuggestion): string => ModelNames.foldClassifierName(type.name.trim())),
      ...(this.workspace.store
        .models()
        .find((model: Model): boolean => model.id === modelId)
        ?.classifiers.map((item: Classifier): string => ModelNames.foldClassifierName(item.name.trim())) ?? []),
    ]);

    return availableName(
      base,
      (name: string): boolean => names.has(ModelNames.foldClassifierName(name)),
      ModelNames.CLASSIFIER_MAX_LENGTH,
    );
  }

  protected update(patch: Partial<DataTypeDraft>): void {
    if (patch.name !== undefined) this.saveNameError.set(null);

    this.draft.update((draft: DataTypeDraft): DataTypeDraft => ({ ...draft, ...patch }));
    this.scheduleSave();
  }

  protected changeBase(value: unknown): void {
    const baseType: BuiltinType | undefined = typeof value === 'string' ? builtinType(value) : undefined;
    const draft: DataTypeDraft = this.draft();
    const target: DataTypeSuggestion | null = this.selection();

    if (!this.canChangeBase() || !baseType || !target || baseType === draft.baseType) return;

    this.baseValue.set(baseType);

    if (draft.constraints.length || draft.literals.length || this.previewBaseChange(target, baseType).properties.length) {
      this.flushChanges();
      this.dialogs.isDetailsOpen.set(false);
      this.baseChange.set(baseType);
    } else this.update({ baseType });
  }

  protected cancelBaseChange(): void {
    this.baseChange.set(null);
    this.baseValue.set(this.draft().baseType);
  }

  protected async confirmBaseChange(): Promise<void> {
    const baseType: BuiltinType | null = this.baseChange();
    const target: DataTypeSuggestion | null = this.selection();

    if (!baseType || !target?.modelId || this.baseChangePlan()?.errors.length) return;

    if (!this.context || !this.workspace.isCurrent(this.context)) return;

    this.flushChanges();
    await this.dialogs.run(
      async (): Promise<void> => {
        await this.saveQueue;
        await this.workspace.actions.changeDataTypeBase(target, baseType);
        this.valueRulesValid.set(true);
        this.baseChange.set(null);
      },
      { closeOnSuccess: false },
    );
  }

  protected setRuleValidity(valid: boolean): void {
    this.valueRulesValid.set(valid);
    this.scheduleSave();
  }

  protected scheduleSave(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout((): void => this.flushChanges(), AUTOSAVE_DELAY_MS);
  }

  protected flushChanges(): void {
    clearTimeout(this.timer);
    const selected: DataTypeSuggestion | null = this.selection();

    if (!selected?.modelId || !this.context || !this.workspace.isCurrent(this.context) || !this.isValid()) return;

    const input: DataTypeDraft = {
      ...this.draft(),
      name: this.draft().name.trim(),
      description: descriptionValue(this.draft().description),
    };
    const snapshot: string = this.snapshot(input);

    this.latestDrafts.set(selected.ref, snapshot);
    const dialog: OpenDialog | null = this.dialogs.current();

    this.saveQueue = this.saveQueue.then((): Promise<void> => this.persistDraft(selected, input, snapshot, dialog));
  }

  private async persistDraft(
    selected: DataTypeSuggestion,
    input: DataTypeDraft,
    snapshot: string,
    dialog: OpenDialog | null,
  ): Promise<void> {
    if (!this.context || !this.workspace.isCurrent(this.context) || this.latestDrafts.get(selected.ref) !== snapshot) return;

    const current: DataType | undefined = this.findType(selected);

    if (
      !current ||
      this.snapshot(this.typeDraft({ ...selected, name: current.name, baseType: current.baseType }, current)) === snapshot
    )
      return;

    const [first, ...rest]: readonly Literal[] = input.literals;

    try {
      await this.workspace.actions.updateDataType(
        selected.dataTypeId,
        { ...input, constraints: [...input.constraints], literals: first ? [first, ...rest] : undefined },
        selected.modelId,
      );

      if (this.dialogs.current() === dialog) this.dialogs.error.set(null);
    } catch (error: unknown) {
      if (error instanceof FieldValidationError && error.field === 'name') {
        this.saveNameError.set({ ref: selected.ref, name: input.name, message: error.message });
      } else if (this.dialogs.current() === dialog) this.dialogs.error.set(errorMessage(error, this.translations));
      else this.projects.reportError(error);
    }
  }

  private previewBaseChange(type: DataTypeSuggestion, baseType: BuiltinType): DataTypeBaseChangePlan {
    const models: readonly Model[] = this.workspace.store.models();

    try {
      return planDataTypeBaseChange(models, type, baseType, this.describeDiagnostic);
    } catch (error: unknown) {
      return { models, properties: [], errors: [errorMessage(error, this.translations)] };
    }
  }

  private withLocations(properties: readonly AffectedProperty[]): readonly AffectedProperty[] {
    const projectId: string | undefined = this.context?.projectId;

    return properties.map((property: AffectedProperty): AffectedProperty => ({
      ...property,
      location:
        projectId && property.modelLevelIndex !== null
          ? {
              projectId,
              levelIndex: property.modelLevelIndex,
              nodeId: property.nodeId,
              attributeId: property.attributeId,
              shapeId: property.shapeId,
            }
          : undefined,
    }));
  }

  private previewRemoval(type: DataTypeSuggestion): DataTypeRemovalPlan {
    const models: readonly Model[] = this.workspace.store.models();

    try {
      return planDataTypeRemoval(models, type, this.describeDiagnostic);
    } catch (error: unknown) {
      return {
        models,
        properties: [],
        removedRules: 0,
        errors: [errorMessage(error, this.translations)],
      };
    }
  }

  protected remove(type: DataTypeSuggestion): void {
    if (!this.context || !this.workspace.isCurrent(this.context)) return;

    if (!this.groups().some((group: DataTypeGroup): boolean => group.id === type.modelId && group.editable)) return;

    this.flushChanges();
    this.dialogs.isDetailsOpen.set(false);
    this.removalTarget.set(type);
  }

  protected async confirmRemoval(): Promise<void> {
    const type: DataTypeSuggestion | null = this.removalTarget();

    if (!type || this.removalPlan()?.errors.length || !this.context || !this.workspace.isCurrent(this.context)) return;

    await this.dialogs.run(
      async (): Promise<void> => {
        await this.saveQueue;
        await this.workspace.actions.replaceAndRemoveDataType(type);
        this.removalTarget.set(null);
      },
      { closeOnSuccess: false },
    );
  }
}
