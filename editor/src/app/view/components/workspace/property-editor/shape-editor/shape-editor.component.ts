import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  linkedSignal,
  viewChild,
  viewChildren,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import {
  LucideArrowLeft,
  LucideEllipsisVertical,
  LucideFileInput,
  LucideFileOutput,
  LucideChevronRight,
  LucideLayers,
  LucideSlidersHorizontal,
  LucideList,
  LucideScan,
  LucideWaypoints,
  LucideCopy,
  LucideEraser,
  LucideInfo,
  LucidePlus,
  LucideSave,
  LucideTags,
  LucideTrash,
  LucideUndo2,
  LucideX,
} from '@lucide/angular';
import {
  ModelFactory,
  ModelNames,
  ModelRef,
  type Attribute,
  type Constraint,
  type Model,
  type Node,
  type Relation,
} from '@ramen-suite/core/model';
import {
  RamenModelFormat,
  type AnnotationShape,
  type AnnotationShapeRelation,
  type AnnotationShapeSuggestion,
} from '@ramen-suite/core/ramen';
import {
  Accordion,
  AccordionHeaderTemplate,
  AccordionActionsTemplate,
  AccordionIndicatorTemplate,
  AccordionItem,
  Button,
  Input,
  List,
  ListItemTemplate,
  Message,
  Menu,
  MenuTrigger,
  MenuItemTemplate,
  Popover,
  PopoverTrigger,
  type ListTrackBy,
} from '@sushi-kit/angular';

import { AnnotationTransferDialog } from '../../../dialogs/annotation-transfer/annotation-transfer.dialog';
import { ShapeRelationFormComponent } from './shape-relation-form/shape-relation-form.component';
import { type VocabularyCategory } from './annotation-vocabularies/annotation-vocabularies';
import { ScrollOverflowDirective } from '../../../../../directives/scroll-overflow.directive';
import { IconTooltipDirective } from '../../../../../directives/tooltip.directive';
import { FieldValidationError } from '../../../../../models/field-validation-error';
import { type AnnotationSourceSelection } from '../../../../../models/annotation-source-selection';
import { type ModelRecord } from '../../../../../models/model-record';
import type { InheritedAttribute, NodeDefinition } from '../../../../../models/workspace-details';
import type { WorkspaceLocation } from '../../../../../models/workspace-location';
import { DialogService } from '../../../../../services/interaction/dialog.service';
import { InteractionStateService } from '../../../../../services/interaction/interaction-state.service';
import { ProjectService } from '../../../../../services/projects/project.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../../services/workspace/workspace.service';
import { ValidationBrowserService } from '../../../../../services/workspace/model/validation-browser.service';
import { annotationIssues, type AnnotationIssues } from '../../../../../utils/annotations/issues';
import { groupBy, updateSetMembership } from '../../../../../utils/collections';
import { descriptionValue, isDescriptionValid } from '../../../../../utils/descriptions';
import { ConfirmationDialog, type ConfirmationOptions } from '../../../dialogs/confirmation/confirmation.dialog';
import { DescriptionFieldComponent } from '../../../shared/description-field/description-field.component';
import { ScrollHintsComponent } from '../../../shared/scroll-hints/scroll-hints.component';
import { PropertyDetailsDialog } from '../../../dialogs/property-details/property-details.dialog';
import { ShapePropertiesComponent } from './shape-properties/shape-properties.component';
import { SettingsHeadingDirective } from '../../../shared/settings-layout/settings-heading.directive';
import { PropertyFormComponent } from '../property-form/property-form.component';
import { AnnotationVocabulariesComponent } from './annotation-vocabularies/annotation-vocabularies.component';
import { AnnotationRuleRowComponent } from './annotation-rule-row/annotation-rule-row.component';
import { availableName, copyName } from '../../../../../utils/model-names';
import { RefinementChipDirective } from '../../../../../directives/refinement-chip.directive';
import { SearchFieldComponent } from '../../../shared/search-field/search-field.component';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';

interface ShapeEntry {
  readonly shape: AnnotationShape;
  readonly modelId: string;
  readonly levelIndex: number;
  readonly modelName: string;
}

interface RuleSection {
  readonly direction: 'incoming' | 'outgoing';
  readonly label: string;
  readonly rules: readonly { readonly rule: AnnotationShapeRelation; readonly index: number }[];
}

interface AnnotationSource {
  readonly name: string;
  readonly colour: string;
  readonly location: WorkspaceLocation;
}

interface ShapeGroup {
  readonly modelId: string;
  readonly modelName: string;
  readonly levelIndex: number;
  readonly entries: readonly ShapeEntry[];
}

/** The second window beside an annotation: one of its properties, a shared node property or a relation rule. */
type ShapeDetail = 'empty' | 'property' | 'shared';
type ShapeRemoval = 'shape' | 'property' | 'relation';
type LeaveScope = 'all' | 'detail';

/**
 * Owns the annotation list in the node column and the annotation windows beside it.
 * The annotation window keeps its name and description draft; property details and relationship rules reuse their dedicated forms.
 */
@Component({
  selector: 'nori-shape-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    SearchFieldComponent,
    RefinementChipDirective,
    NgTemplateOutlet,
    FormsModule,
    TranslocoDirective,
    Accordion,
    AccordionHeaderTemplate,
    AccordionActionsTemplate,
    AccordionIndicatorTemplate,
    AccordionItem,
    Button,
    Input,
    List,
    ListItemTemplate,
    Message,
    ScrollOverflowDirective,
    ScrollHintsComponent,
    IconTooltipDirective,
    ShapePropertiesComponent,
    AnnotationRuleRowComponent,
    ShapeRelationFormComponent,
    Popover,
    PopoverTrigger,
    SettingsHeadingDirective,
    PropertyFormComponent,
    DescriptionFieldComponent,
    LucideArrowLeft,
    LucideEllipsisVertical,
    LucideFileInput,
    LucideFileOutput,
    Menu,
    MenuTrigger,
    MenuItemTemplate,
    LucideChevronRight,
    LucideLayers,
    LucideSlidersHorizontal,
    LucideList,
    LucideScan,
    LucideWaypoints,
    LucideCopy,
    LucideEraser,
    LucideInfo,
    LucidePlus,
    LucideSave,
    LucideTags,
    LucideTrash,
    LucideUndo2,
    LucideX,
  ],
  templateUrl: './shape-editor.component.html',
  styleUrl: './shape-editor.component.scss',
})
export class ShapeEditorComponent {
  protected readonly nameMaxLength: number = ModelNames.CLASSIFIER_MAX_LENGTH;
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly validation: ValidationBrowserService = inject(ValidationBrowserService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly interactions: InteractionStateService = inject(InteractionStateService);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly element: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector: Injector = inject(Injector);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly propertyRows: Signal<ShapePropertiesComponent | undefined> = viewChild(ShapePropertiesComponent);
  protected readonly form: Signal<PropertyFormComponent | undefined> = viewChild(PropertyFormComponent);

  private readonly nodeContext: Signal<string> = computed(
    (): string =>
      `${this.workspace.context()?.projectId}:${this.workspace.context()?.modelId}:${this.workspace.store.currentNodeId()}`,
  );

  /** Whether the annotation windows own the window area; the list stays visible either way. */
  public readonly active: InputSignal<boolean> = input(false);
  /** Lets the workspace resolve its own drafts before an annotation takes over the window area. */
  public readonly canActivate: InputSignal<() => boolean> = input((): boolean => true);
  public readonly switchingNode: InputSignal<boolean> = input(false);
  public readonly activated: OutputEmitterRef<void> = output();
  public readonly inspectNode: OutputEmitterRef<string> = output();
  public readonly inspectSource: OutputEmitterRef<WorkspaceLocation> = output();
  public readonly inspectPropertySource: OutputEmitterRef<InheritedAttribute> = output();

  protected readonly isSavingSettings: WritableSignal<boolean> = signal(false);
  public readonly isBusy: WritableSignal<boolean> = signal(false);
  public readonly isMobileDetailVisible: WritableSignal<boolean> = linkedSignal({
    source: this.nodeContext,
    computation: (): boolean => false,
  });
  protected readonly nameError: WritableSignal<string | null> = linkedSignal({
    source: this.nodeContext,
    computation: (): string | null => null,
  });
  protected readonly search: WritableSignal<string> = linkedSignal({ source: this.nodeContext, computation: (): string => '' });
  protected readonly collapsedGroups: WritableSignal<ReadonlySet<string>> = linkedSignal({
    source: this.nodeContext,
    computation: (): ReadonlySet<string> => new Set<string>(),
  });
  protected readonly shapeId: WritableSignal<string | null> = linkedSignal({
    source: this.nodeContext,
    computation: (): string | null => null,
  });
  protected readonly isCreating: WritableSignal<boolean> = linkedSignal({
    source: this.nodeContext,
    computation: (): boolean => false,
  });
  protected readonly detail: WritableSignal<ShapeDetail> = linkedSignal({
    source: this.nodeContext,
    computation: (): ShapeDetail => 'empty',
  });
  protected readonly propertyId: WritableSignal<string | null> = linkedSignal({
    source: this.nodeContext,
    computation: (): string | null => null,
  });
  protected readonly shared: WritableSignal<InheritedAttribute | null> = linkedSignal({
    source: this.nodeContext,
    computation: (): InheritedAttribute | null => null,
  });
  protected readonly relationIndex: WritableSignal<number> = linkedSignal({
    source: this.nodeContext,
    computation: (): number => -1,
  });
  protected readonly name: WritableSignal<string> = linkedSignal({ source: this.nodeContext, computation: (): string => '' });
  protected readonly description: WritableSignal<string> = linkedSignal({
    source: this.nodeContext,
    computation: (): string => '',
  });
  private readonly initialDescription: WritableSignal<string> = linkedSignal({
    source: this.nodeContext,
    computation: (): string => '',
  });
  private readonly initialName: WritableSignal<string> = linkedSignal({
    source: this.nodeContext,
    computation: (): string => '',
  });

  protected readonly shapes: Signal<readonly ShapeEntry[]> = computed((): readonly ShapeEntry[] => {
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
  protected readonly ownShapeCount: Signal<number> = computed(
    (): number =>
      this.shapes().filter(
        (entry: ShapeEntry): boolean =>
          entry.modelId === this.workspace.store.currentModel()?.id &&
          entry.shape.annotationId === this.workspace.store.currentNodeId(),
      ).length,
  );

  protected readonly existingTypes: Signal<readonly string[]> = computed((): string[] =>
    this.shapes().map((entry: ShapeEntry): string => entry.shape.type),
  );
  protected readonly filteredShapes: Signal<readonly ShapeEntry[]> = computed((): ShapeEntry[] => {
    const query: string = this.search().trim().toLowerCase();

    return this.shapes().filter((entry: ShapeEntry): boolean =>
      `${entry.shape.type} ${entry.modelName}`.toLowerCase().includes(query),
    );
  });
  protected readonly shapeGroups: Signal<readonly ShapeGroup[]> = computed((): ShapeGroup[] => {
    const groups: ShapeGroup[] = [...groupBy(this.filteredShapes(), (entry: ShapeEntry): string => entry.modelId)].map(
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
  });
  protected readonly selected: Signal<ShapeEntry | undefined> = computed((): ShapeEntry | undefined =>
    this.shapes().find((item: ShapeEntry): boolean => item.shape.id === this.shapeId()),
  );
  protected readonly selectedIssues: Signal<AnnotationIssues> = computed((): AnnotationIssues => {
    const entry: ShapeEntry | undefined = this.selected();

    return annotationIssues(this.validation.findings(), entry?.modelId ?? '', entry?.shape.id ?? '');
  });

  private readonly sourceLocation: Signal<WorkspaceLocation | null> = computed((): WorkspaceLocation | null => {
    const projectId: string | undefined = this.workspace.context()?.projectId;

    if (!projectId) return null;

    const property: InheritedAttribute | null = this.shared();

    if (property) return { projectId, levelIndex: property.levelIndex, nodeId: this.qualify(property.nodeId, property.modelId) };

    const entry: ShapeEntry | undefined = this.selected();

    if (!entry) return null;

    return { projectId, levelIndex: entry.levelIndex, nodeId: this.qualify(entry.shape.annotationId, entry.modelId) };
  });
  protected readonly source: Signal<AnnotationSource | null> = computed((): AnnotationSource | null => {
    const location: WorkspaceLocation | null = this.sourceLocation();

    if (!location?.nodeId) return null;

    const node: Node | undefined = this.workspace.store.getDraft().getNode(location.nodeId);

    if (!node) return null;

    const base: string = ModelRef.localId(node.superTypes[0] ?? node.id);

    return { name: node.name, colour: this.workspace.store.currentNodeColours()[base] ?? 'var(--color-base-content)', location };
  });
  protected readonly isEditable: Signal<boolean> = computed(
    (): boolean =>
      this.workspace.queries.isEditable() &&
      (!this.selected() || this.selected()?.modelId === this.workspace.store.currentModel()?.id),
  );
  protected readonly attribute: Signal<Attribute | undefined> = computed((): Attribute | undefined =>
    this.selected()?.shape.properties.find((item: Attribute): boolean => item.id === this.propertyId()),
  );
  private readonly ruleRows: Signal<readonly AnnotationRuleRowComponent[]> = viewChildren(AnnotationRuleRowComponent);
  private readonly creationForms: Signal<readonly ShapeRelationFormComponent[]> = viewChildren('newRuleForm');
  protected readonly ruleSections: Signal<readonly RuleSection[]> = computed((): readonly RuleSection[] => {
    const rules: readonly { readonly rule: AnnotationShapeRelation; readonly index: number }[] = (
      this.selected()?.shape.relations ?? []
    ).map((rule: AnnotationShapeRelation, index: number): { rule: AnnotationShapeRelation; index: number } => ({
      rule,
      index,
    }));

    return [
      {
        direction: 'incoming',
        label: 'editor.shapes.simpleRules.annotates',
        rules: rules.filter(
          ({ rule }: { readonly rule: AnnotationShapeRelation; readonly index: number }): boolean =>
            rule.direction === 'incoming',
        ),
      },
      {
        direction: 'outgoing',
        label: 'editor.shapes.simpleRules.refersTo',
        rules: rules.filter(
          ({ rule }: { readonly rule: AnnotationShapeRelation; readonly index: number }): boolean =>
            rule.direction === 'outgoing',
        ),
      },
    ];
  });
  public readonly isPending: Signal<boolean> = computed(
    (): boolean =>
      this.isBusy() ||
      !!this.form()?.isSaving() ||
      this.dialogs.isPending() ||
      this.ruleRows().some((row: AnnotationRuleRowComponent): boolean => row.isSaving()) ||
      this.creationForms().some((form: ShapeRelationFormComponent): boolean => form.isSaving()),
  );
  protected readonly sharedProperties: Signal<readonly InheritedAttribute[]> = computed((): InheritedAttribute[] => {
    const node: Node | null = this.workspace.queries.currentNode();
    const modelId: string = this.workspace.queries.nodeOwner()?.modelId ?? this.workspace.store.currentModel()?.id ?? '';

    return [
      ...[...this.workspace.queries.inheritedAttributes().values()].flat(),
      ...(node?.attributes ?? []).map((attribute: Attribute): InheritedAttribute => ({
        attribute,
        modelId,
        nodeId: node?.id ?? '',
        nodeName: node?.name ?? '',
        levelIndex: this.workspace.queries.nodeOwner()?.levelIndex ?? 0,
      })),
    ];
  });
  /** Local relation IDs that the selected annotation may set; the open rule narrows them to itself. */
  public readonly highlightedRelations: Signal<ReadonlySet<string>> = computed((): ReadonlySet<string> => {
    const shape: AnnotationShape | undefined = this.active() ? this.selected()?.shape : undefined;

    if (!shape) return new Set();

    const index: number =
      this.ruleRows()
        .find((row: AnnotationRuleRowComponent): boolean => row.isOpen())
        ?.index() ?? -1;
    const rules: readonly AnnotationShapeRelation[] = index >= 0 ? shape.relations.slice(index, index + 1) : shape.relations;

    return new Set(rules.flatMap((rule: AnnotationShapeRelation): string[] => rule.relationIds.map(ModelRef.localId)));
  });

  protected readonly trackShape: ListTrackBy<ShapeEntry> = (_index: number, entry: ShapeEntry): string =>
    `${entry.modelId}:${entry.shape.id}`;
  protected readonly trackProperty: ListTrackBy<Attribute> = (_index: number, item: Attribute): string => item.id;

  public constructor() {
    afterRenderEffect((): void => {
      const id: string | null = this.shapeId();

      this.detail();
      this.propertyId();
      this.relationIndex();

      if (!id || !this.active()) return;

      const host: HTMLElement = this.element.nativeElement;
      const row: HTMLElement | undefined = [...host.querySelectorAll<HTMLElement>('[data-shape-id]')].find(
        (item: HTMLElement): boolean => item.dataset['shapeId'] === id,
      );
      const scroll: HTMLElement | null = host.querySelector('.shape-list [noriScrollOverflow]');

      if (!row || !scroll) return;

      const bounds: DOMRect = row.getBoundingClientRect();
      const viewport: DOMRect = scroll.getBoundingClientRect();

      if (bounds.top < viewport.top) scroll.scrollTop += bounds.top - viewport.top;
      else if (bounds.bottom > viewport.bottom) scroll.scrollTop += bounds.bottom - viewport.bottom;
    });
  }

  protected ruleCreated(index: number, editor: Popover): void {
    editor.hide(false);
    afterNextRender(
      (): void => {
        this.ruleRows()
          .find((row: AnnotationRuleRowComponent): boolean => row.index() === index)
          ?.focusTargets();
      },
      { injector: this.injector },
    );
  }

  public async savePendingProperties(): Promise<void> {
    await this.propertyRows()?.savePendingChanges();
  }

  /** Resolves unsaved annotation drafts; returns false while a decision is pending. */
  public canLeave(scope: LeaveScope = 'all'): boolean {
    if (this.isPending()) return false;

    const changed: boolean = scope === 'all' ? this.hasChanges() : this.detailChanged();

    if (!changed) return true;

    const options: ConfirmationOptions = {
      title: this.translations.translate('editor.shapes.changes'),
      message: { key: 'editor.unsavedChangesMessage', params: {} },
      buttons: [
        [
          { label: this.translations.translate('common.cancel') },
          { label: this.translations.translate('editor.discardChanges'), click: (): void => this.discardChanges(scope) },
          {
            label: this.translations.translate('common.save'),
            severity: 'primary',
            click: (): Promise<void> => this.saveChanges(scope),
          },
        ],
      ],
    };

    this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });

    return false;
  }

  protected hasChanges(): boolean {
    return this.settingsChanged() || this.detailChanged();
  }

  protected settingsChanged(): boolean {
    if (!this.selected() && !this.isCreating()) return false;

    return this.name().trim() !== this.initialName() || descriptionValue(this.description()) !== this.initialDescription();
  }

  protected detailChanged(): boolean {
    return this.detail() === 'property' && (this.form()?.hasChanges() ?? false);
  }

  protected handleTransferAction(action: unknown): void {
    if (action === 'deleteAll') this.requestAllRemoval();
    else this.openTransfer(action);
  }

  private requestAllRemoval(): void {
    const context: WorkspaceContext | null = this.workspace.context();
    const nodeId: string | null = this.workspace.store.currentNodeId();
    const count: number = this.ownShapeCount();

    if (!context || !nodeId || !count || !this.workspace.queries.isEditable() || this.dialogs.current() || !this.canLeave())
      return;

    const options: ConfirmationOptions = {
      title: this.translations.translate('editor.shapes.deleteAllTitle'),
      note: this.translations.translate('editor.shapes.deleteAllNote'),
      message: {
        key: 'editor.shapes.deleteAllMessage',
        params: {
          annotations: this.translations.translate('editor.shapes.' + (count === 1 ? 'deleteOne' : 'deleteMany'), { count }),
        },
      },
      buttons: [
        [
          { label: this.translations.translate('common.cancel') },
          {
            label: this.translations.translate('editor.shapes.transfer.deleteAll'),
            severity: 'error',
            click: async (): Promise<void> => {
              if (!this.isCurrentNode(context, nodeId)) return;

              await this.workspace.actions.removeNodeAnnotations(nodeId);

              if (this.isCurrentNode(context, nodeId)) this.closeShape();
            },
          },
        ],
      ],
    };

    this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });
  }

  protected openTransfer(mode: unknown): void {
    if ((mode !== 'import' && mode !== 'export') || this.dialogs.current() || this.dialogs.isPending() || !this.canLeave())
      return;

    const nodeId: string | null = this.workspace.store.currentNodeId();

    if (!nodeId) return;

    this.dialogs.open(AnnotationTransferDialog, {
      width: '30rem',
      headerKey: `editor.shapes.transfer.${mode}`,
      inputValues: { nodeId, mode },
    });
  }

  protected hasIssues(entry: ShapeEntry): boolean {
    return annotationIssues(this.validation.findings(), entry.modelId, entry.shape.id).all.length > 0;
  }

  protected open(entry: ShapeEntry): void {
    if (!this.takeOver()) return;

    this.showShape(entry.shape);
  }

  protected startCreate(): void {
    if (!this.takeOver()) return;

    this.search.set('');
    this.shapeId.set(null);
    this.isCreating.set(true);
    this.clearDetail();
    this.loadSettings('', '');
    this.isMobileDetailVisible.set(true);
    this.focus('#annotation-name');
  }

  public openVocabularies(initialCategory: VocabularyCategory = 'structure'): void {
    const nodeId: string | null = this.workspace.store.currentNodeId();

    if (!nodeId || !this.canLeave()) return;

    this.dialogs.open(AnnotationVocabulariesComponent, {
      size: 'settings',
      closeOnBackdrop: true,
      headerKey: 'editor.shapes.vocabularies.title',
      inputValues: { nodeId, initialCategory },
    });
  }

  protected handleGroupExpansion(key: string, expanded: readonly string[]): void {
    this.collapsedGroups.update((current: ReadonlySet<string>): ReadonlySet<string> =>
      updateSetMembership(current, key, expanded.length === 0),
    );
  }

  protected changeSearch(value: string): void {
    this.search.set(value);
  }

  protected inspectOrigin(): void {
    const source: AnnotationSource | null = this.source();

    if (!source || !this.canLeave()) return;

    const property: InheritedAttribute | null = this.shared();

    if (property) this.inspectPropertySource.emit(property);
    else this.inspectSource.emit(source.location);
  }

  public focusProperty(shapeId: string, attributeId: string): boolean {
    const entry: ShapeEntry | undefined = this.shapes().find(
      (item: ShapeEntry): boolean =>
        item.shape.id === shapeId && item.shape.properties.some((property: Attribute): boolean => property.id === attributeId),
    );

    if (!entry) return false;

    this.showShape(entry.shape);
    afterNextRender(
      (): void => {
        this.propertyRows()?.focusProperty(attributeId, true);
      },
      { injector: this.injector },
    );

    return true;
  }

  public focusAnnotation(id: string): boolean {
    const entry: ShapeEntry | undefined = this.shapes().find((item: ShapeEntry): boolean => item.shape.id === id);

    if (!entry) return false;

    this.showShape(entry.shape);

    return true;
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

  public captureSourceSelection(): AnnotationSourceSelection | undefined {
    const entry: ShapeEntry | undefined = this.selected();

    if (!entry) return undefined;

    const property: InheritedAttribute | null = this.shared();

    return {
      shapeId: entry.shape.id,
      modelId: entry.modelId,
      property: property ? { id: property.attribute.id, modelId: property.modelId } : null,
    };
  }

  public restoreSourceSelection(selection: AnnotationSourceSelection): boolean {
    const entry: ShapeEntry | undefined = this.shapes().find(
      (item: ShapeEntry): boolean => item.shape.id === selection.shapeId && item.modelId === selection.modelId,
    );

    if (!entry) return false;

    const sourceProperty: AnnotationSourceSelection['property'] = selection.property;
    const property: InheritedAttribute | undefined = this.sharedProperties().find(
      (item: InheritedAttribute): boolean =>
        sourceProperty !== null && item.attribute.id === sourceProperty.id && item.modelId === sourceProperty.modelId,
    );

    this.showShape(
      entry.shape,
      property ? '.shape-detail-window [data-annotation-source]' : '.shape-window [data-annotation-source]',
    );

    if (property) {
      this.shared.set(property);
      this.detail.set('shared');
    }

    return true;
  }

  protected selectProperty(attributeId: string | null): void {
    if (!this.canLeave('detail')) return;

    const entry: ShapeEntry | undefined = this.selected();
    const attribute: Attribute | undefined = entry?.shape.properties.find((item: Attribute): boolean => item.id === attributeId);

    if (!entry || !attribute) return;

    this.clearDetail();
    this.propertyId.set(attribute.id);
    this.dialogs.open(PropertyDetailsDialog, {
      size: 'settings',
      header: this.translations.translate(this.isEditable() ? 'editor.propertyList.details' : 'editor.propertyList.view', {
        name: attribute.name,
      }),
      inputValues: { attribute, shapeId: entry.shape.id, editable: this.isEditable(), levelIndex: entry.levelIndex },
    });
  }

  protected removeRelation(index: number): void {
    if (!this.canLeave('detail')) return;

    this.relationIndex.set(index);
    this.requestRemoval('relation');
  }

  protected closeDetail(): void {
    if (this.canLeave('detail')) this.clearDetail();
  }

  protected async saveSettings(): Promise<void> {
    const nodeId: string | null = this.workspace.store.currentNodeId();
    const context: WorkspaceContext | null = this.workspace.context();
    const type: string = this.name().trim();

    if (this.isPending() || !this.isEditable() || !this.settingsChanged() || !nodeId || !context) return;

    if (!isDescriptionValid(this.description())) {
      this.focus('.shape-window textarea');

      return;
    }

    if (!type) {
      this.nameError.set(this.translations.translate('editor.shapes.nameRequired'));
      this.focus('#annotation-name');

      return;
    }

    const description: string = descriptionValue(this.description());

    this.isSavingSettings.set(true);

    try {
      await this.run(async (): Promise<void> => {
        const id: string | undefined = this.selected()?.shape.id;
        const shape: AnnotationShape = id
          ? await this.workspace.actions.updateAnnotationShape(id, { type, description })
          : await this.workspace.actions.createAnnotationShape({ nodeId, type, description });

        if (!this.isCurrentNode(context, nodeId)) return;

        this.shapeId.set(shape.id);
        this.isCreating.set(false);
        this.initialName.set(type);
        this.initialDescription.set(description);

        if (this.name().trim() === type) this.name.set(type);
      });
    } finally {
      this.isSavingSettings.set(false);
    }
  }

  protected async saveDetail(): Promise<void> {
    if (this.isPending() || !this.isEditable() || !this.detailChanged()) return;

    await this.form()?.commit();
  }

  protected discardSettings(): void {
    this.nameError.set(null);
    this.name.set(this.initialName());
    this.description.set(this.initialDescription());
  }

  protected discardDetail(): void {
    this.form()?.reset();
  }

  protected canRemoveEntry(entry: ShapeEntry | undefined): boolean {
    return this.workspace.queries.isEditable() && entry?.modelId === this.workspace.store.currentModel()?.id;
  }

  protected requestRemoval(removal: ShapeRemoval, entry: ShapeEntry | undefined = this.selected()): void {
    if (!this.canRemoveEntry(entry)) return;

    const shape: AnnotationShape | undefined = entry?.shape;
    const context: WorkspaceContext | null = this.workspace.context();
    const nodeId: string | null = this.workspace.store.currentNodeId();

    if (!shape || !context || !nodeId || !this.canLeave(removal === 'shape' ? 'all' : 'detail')) return;

    try {
      this.interactions.assertCanMutate();
    } catch (error: unknown) {
      this.projects.reportError(error);

      return;
    }

    const options: ConfirmationOptions = {
      title: this.translations.translate('editor.shapes.removeTitles.' + removal),
      message: { key: 'editor.shapes.remove.' + removal, params: { name: shape.type } },
      note: removal === 'shape' ? this.translations.translate('editor.shapes.removeShapeNote') : undefined,
      buttons: [
        [
          { label: this.translations.translate('common.cancel') },
          {
            label: this.translations.translate('editor.shapes.removeAction'),
            severity: 'error',
            click: (): Promise<void> => this.remove(removal, shape, context, nodeId),
          },
        ],
      ],
    };

    this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });
  }

  protected async duplicateShape(entry: ShapeEntry | undefined = this.selected()): Promise<void> {
    if (!this.workspace.queries.isEditable()) return;

    const shape: AnnotationShape | undefined = entry?.shape;
    const nodeId: string | null = this.workspace.store.currentNodeId();
    const context: WorkspaceContext | null = this.workspace.context();

    if (!shape || !nodeId || !context || !this.canLeave()) return;

    await this.run(async (): Promise<void> => {
      const copy: AnnotationShape = await this.workspace.actions.createAnnotationShape({
        nodeId,
        type: this.availableCopyName(shape.type),
        description: shape.description,
        relations: shape.relations,
        properties: shape.properties.map((property: Attribute): Attribute => ({
          ...property,
          id: ModelFactory.createIdentifier(),
          constraints: property.constraints?.map((constraint: Constraint): Constraint => ({
            ...constraint,
            id: ModelFactory.createIdentifier(),
          })),
        })),
      });

      if (this.isCurrentNode(context, nodeId)) this.showShape(copy);
    });
  }

  protected savedProperty(id: string): void {
    this.propertyId.set(id);
    this.focus('.shape-detail-window input:not(:disabled)');
  }

  protected showList(): void {
    if (this.canLeave()) this.isMobileDetailVisible.set(false);
  }

  private takeOver(): boolean {
    if (!this.active() && !this.canActivate()()) return false;

    if (!this.canLeave()) return false;

    this.activated.emit();

    return true;
  }

  private showShape(shape: AnnotationShape, focusSelector: string = '#annotation-name'): void {
    const entry: ShapeEntry | undefined = this.shapes().find((item: ShapeEntry): boolean => item.shape.id === shape.id);

    if (entry)
      this.collapsedGroups.update((groups: ReadonlySet<string>): ReadonlySet<string> =>
        updateSetMembership(groups, entry.modelId, false),
      );

    if (!this.filteredShapes().some((item: ShapeEntry): boolean => item.shape.id === shape.id)) this.search.set('');

    this.shapeId.set(shape.id);
    this.isCreating.set(false);
    this.clearDetail();
    this.loadSettings(shape.type, shape.description ?? '');
    this.isMobileDetailVisible.set(true);
    this.focus(focusSelector);
  }

  private closeShape(): void {
    this.shapeId.set(null);
    this.isCreating.set(false);
    this.clearDetail();
    this.loadSettings('', '');
    this.isMobileDetailVisible.set(false);
  }

  private loadSettings(name: string, description: string): void {
    this.name.set(name);
    this.initialName.set(name);
    this.description.set(description);
    this.initialDescription.set(description);
    this.nameError.set(null);
  }

  private async saveChanges(scope: LeaveScope): Promise<void> {
    if (scope === 'all' && this.settingsChanged()) await this.saveSettings();

    if (this.detailChanged()) await this.saveDetail();
  }

  private discardChanges(scope: LeaveScope): void {
    if (scope === 'all') this.discardSettings();

    this.discardDetail();
  }

  private async remove(removal: ShapeRemoval, shape: AnnotationShape, context: WorkspaceContext, nodeId: string): Promise<void> {
    if (!this.isCurrentNode(context, nodeId)) return;

    if (removal === 'shape') await this.workspace.actions.removeAnnotationShape(shape.id);
    else if (removal === 'property') await this.workspace.actions.removeShapeProperty(shape.id, this.propertyId() ?? '');
    else {
      const index: number = this.relationIndex();

      await this.workspace.actions.updateAnnotationShape(shape.id, {
        relations: shape.relations.filter((_item: AnnotationShapeRelation, position: number): boolean => position !== index),
      });
    }

    if (!this.isCurrentNode(context, nodeId)) return;

    if (removal === 'shape') {
      if (this.shapeId() === shape.id) this.closeShape();
    } else this.clearDetail();
  }

  private availableCopyName(type: string): string {
    const names: ReadonlySet<string> = new Set(this.existingTypes());

    return availableName(copyName(type, this.nameMaxLength), (name: string): boolean => names.has(name), this.nameMaxLength);
  }

  protected ruleRelations(rule: AnnotationShapeRelation): readonly Relation[] {
    const modelId: string = this.selected()?.modelId ?? '';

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

  private focus(selector: string): void {
    afterNextRender(
      (): void => {
        if (this.destroyRef.destroyed) return;

        const host: HTMLElement = this.element.nativeElement;

        (host.querySelector<HTMLElement>(selector) ?? host.querySelector<HTMLElement>('.shape-window'))?.focus();
      },
      { injector: this.injector },
    );
  }

  private isCurrentNode(context: WorkspaceContext, nodeId: string): boolean {
    return !this.destroyRef.destroyed && this.workspace.isCurrent(context) && this.workspace.store.currentNodeId() === nodeId;
  }

  private clearDetail(): void {
    this.detail.set('empty');
    this.propertyId.set(null);
    this.shared.set(null);
    this.relationIndex.set(-1);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    const context: WorkspaceContext | null = this.workspace.context();

    if (this.isBusy() || !context || !this.isEditable()) return;

    this.isBusy.set(true);
    this.nameError.set(null);

    try {
      await action();
    } catch (error: unknown) {
      if (this.destroyRef.destroyed || !this.workspace.isCurrent(context)) return;

      if (error instanceof FieldValidationError && error.field === 'name') {
        this.nameError.set(error.message);
        this.focus('#annotation-name');
      } else this.projects.reportError(error);
    } finally {
      this.isBusy.set(false);
    }
  }
}
