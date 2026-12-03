import {
  afterEveryRender,
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  DestroyRef,
  ElementRef,
  Injector,
  inject,
  linkedSignal,
  signal,
  viewChild,
  viewChildren,
  type Signal,
  type WritableSignal,
} from '@angular/core';

import { translateSignal, TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideUndo2, LucideRedo2, LucideList, LucideSpline, LucideTags, LucideX } from '@lucide/angular';
import { ModelRef, type Attribute, type AttributeInput, type Relation } from '@ramen-suite/core/model';
import {
  Accordion,
  AccordionHeaderTemplate,
  AccordionItem,
  Button,
  Card,
  Divider,
  type AccordionValue,
  type MenuItem,
} from '@sushi-kit/angular';

import { AnnotationVocabularyCategoriesComponent } from './shape-editor/annotation-vocabularies/annotation-vocabulary-categories.component';
import { AnnotationPropertySharingService } from '../../../../services/workspace/workflows/annotation-property-sharing.service';
import { isShortcutEventBlocked } from '../../../../utils/shortcuts/event-guard';
import type { InheritedAttribute, NodeDefinition } from '../../../../models/workspace-details';
import type { WorkspaceLocation } from '../../../../models/workspace-location';
import { ActionFeedbackService } from '../../../../services/interaction/action-feedback.service';
import { InteractionStateService } from '../../../../services/interaction/interaction-state.service';
import { ShortcutService } from '../../../../services/interaction/shortcut.service';
import { ModelHistoryService } from '../../../../services/workspace/model/model-history.service';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { DataTypesDialog } from '../../dialogs/data-types/data-types.dialog';
import { IconTooltipDirective } from '../../../../directives/tooltip.directive';
import { ScrollOverflowDirective } from '../../../../directives/scroll-overflow.directive';
import { ScrollHintsComponent } from '../../shared/scroll-hints/scroll-hints.component';
import { RelationEditingService } from '../../../../services/workspace/editing/relation-editing.service';
import { PropertyEditingService } from '../../../../services/workspace/editing/property-editing.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../services/workspace/workspace.service';
import { ConfirmationDialog, type ConfirmationOptions } from '../../dialogs/confirmation/confirmation.dialog';
import { DialogHostComponent } from '../../shell/dialog-host/dialog-host.component';
import { ModelValidationComponent } from '../model-validation/model-validation.component';
import { NodeContextPanelComponent } from './node-context-panel/node-context-panel.component';
import { NodeNeighbourhoodComponent } from './node-neighbourhood/node-neighbourhood.component';
import { ShapeEditorComponent } from './shape-editor/shape-editor.component';
import { type AnnotationSourceSelection } from '../../../../models/annotation-source-selection';
import { PropertySuggestionsComponent } from './property-suggestions/property-suggestions.component';
import { PropertyListComponent } from './property-list/property-list.component';
import { RelationshipRowComponent } from './relationship-row/relationship-row.component';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';

interface RelationshipRow {
  readonly relation: Relation;
  readonly key: string;
  readonly endpoint: Relation['from'];
  readonly isIncoming: boolean;
  readonly isSelfRelation: boolean;
}

type NodeSelection = NonNullable<ReturnType<PropertyEditingService['current']>>;

interface SourceReturn {
  readonly selection: NodeSelection;
  readonly target:
    | { readonly kind: 'property'; readonly property: InheritedAttribute }
    | { readonly kind: 'annotation'; readonly selection: AnnotationSourceSelection };
}

interface NodeChangeOptions {
  readonly focusProperty?: boolean;
  readonly onNavigated?: () => void;
  readonly restoreFocus?: () => boolean;
}

/**
 * Lays out the node column (context, neighbourhood, properties, annotations) beside the editing windows.
 * Coordinates property drafts, explicit save decisions and node navigation.
 */
@Component({
  selector: 'nori-property-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'handleEscape($event)', '(document:keydown)': 'handleShortcut($event)' },
  imports: [
    EmptyStateComponent,
    LucideX,
    LucideUndo2,
    LucideRedo2,
    Divider,
    IconTooltipDirective,
    TranslocoDirective,
    Accordion,
    AccordionHeaderTemplate,
    AccordionItem,
    Button,
    Card,
    ScrollOverflowDirective,
    ScrollHintsComponent,
    LucideList,
    LucideSpline,
    LucideTags,
    PropertyListComponent,
    PropertySuggestionsComponent,
    AnnotationVocabularyCategoriesComponent,
    RelationshipRowComponent,
    ShapeEditorComponent,
    NodeContextPanelComponent,
    NodeNeighbourhoodComponent,
    DialogHostComponent,
    ModelValidationComponent,
  ],
  templateUrl: './property-editor.component.html',
  styleUrl: './property-editor.component.scss',
})
export class PropertyEditorComponent {
  protected readonly editing: PropertyEditingService = inject(PropertyEditingService);
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly sourceReturn: WritableSignal<SourceReturn | null> = signal(null);
  protected readonly relationEditing: RelationEditingService = inject(RelationEditingService);
  private readonly shortcuts: ShortcutService = inject(ShortcutService);
  protected readonly modelHistory: ModelHistoryService = inject(ModelHistoryService);
  private readonly feedback: ActionFeedbackService = inject(ActionFeedbackService);
  private readonly interactions: InteractionStateService = inject(InteractionStateService);
  protected readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly element: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly sharing: AnnotationPropertySharingService = inject(AnnotationPropertySharingService);
  private readonly injector: Injector = inject(Injector);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);

  protected readonly shapeEditor: Signal<ShapeEditorComponent | undefined> = viewChild(ShapeEditorComponent);
  protected readonly propertySuggestions: Signal<PropertySuggestionsComponent | undefined> =
    viewChild(PropertySuggestionsComponent);
  protected readonly suggestionsReady: WritableSignal<boolean> = signal(false);
  private readonly neighbourhood: Signal<NodeNeighbourhoodComponent | undefined> = viewChild(NodeNeighbourhoodComponent);
  private readonly propertyList: Signal<PropertyListComponent | undefined> = viewChild(PropertyListComponent);
  protected readonly isSwitchingNode: WritableSignal<boolean> = signal(false);
  protected readonly isDetailVisible: WritableSignal<boolean> = signal(true);
  private readonly lifetime: AbortController = new AbortController();

  protected readonly properties: Signal<readonly Attribute[]> = computed(
    (): Attribute[] => this.workspace.queries.currentNode()?.attributes ?? [],
  );
  protected readonly areControlsUnavailable: Signal<boolean> = computed(
    (): boolean => this.editing.isChangingNode() || this.isSwitchingNode(),
  );
  private readonly isAddingSuggestions: WritableSignal<boolean> = signal(false);
  protected readonly isActionPending: Signal<boolean> = computed(
    (): boolean =>
      this.areControlsUnavailable() ||
      this.isAddingSuggestions() ||
      this.dialogs.isPending() ||
      this.relationEditing.isPending() ||
      !!this.propertyList()?.isBusy(),
  );

  protected readonly areAnnotationsVisible: Signal<boolean> = this.editing.canEditAnnotations;
  protected readonly isShowingAnnotations: Signal<boolean> = computed(
    (): boolean => this.areAnnotationsVisible() && this.editing.section() === 'shapes',
  );
  private readonly propertiesLabel: Signal<string> = translateSignal('editor.properties');
  private readonly annotationsLabel: Signal<string> = translateSignal('editor.annotations');
  private readonly relationshipsLabel: Signal<string> = translateSignal('editor.nodeWorkspace.relationships');
  protected readonly navigationItems: Signal<readonly MenuItem[]> = computed((): readonly MenuItem[] => {
    const items: MenuItem[] = [
      {
        label: this.propertiesLabel(),
        value: 'properties',
      },
      { label: this.relationshipsLabel(), value: 'relationships' },
    ];

    if (this.areAnnotationsVisible()) {
      items.push({ label: this.annotationsLabel(), value: 'shapes' });
    }

    return items;
  });
  protected readonly expandedRelationshipGroups: WritableSignal<readonly AccordionValue[]> = signal(['own']);
  protected readonly relationships: Signal<readonly RelationshipRow[]> = computed((): RelationshipRow[] => {
    const reference: string | null = this.workspace.store.currentNodeId();
    const modelId: string | undefined = this.workspace.store.currentModel()?.id;

    if (!reference || !modelId) return [];

    const qualify: (id: string) => string = (id: string): string =>
      ModelRef.isQualified(id) ? id : ModelRef.qualify(modelId, id);
    const current: string = qualify(reference);
    const rows: RelationshipRow[] = [];

    for (const relation of this.workspace.queries.currentRelations()) {
      const isSource: boolean = qualify(relation.from.nodeId) === current;
      const isTarget: boolean = qualify(relation.to.nodeId) === current;

      if (!isSource && !isTarget) continue;

      rows.push({
        relation,
        key: current + '/' + relation.id,
        endpoint: isSource ? relation.to : relation.from,
        isIncoming: !isSource,
        isSelfRelation: isSource && isTarget,
      });
    }

    const collator: Intl.Collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
    const label: (id: string) => string = (id: string): string => this.workspace.queries.resolveNodeLabel(id);

    return rows.sort(
      (left: RelationshipRow, right: RelationshipRow): number =>
        collator.compare(left.relation.name, right.relation.name) ||
        collator.compare(label(left.relation.from.nodeId), label(right.relation.from.nodeId)),
    );
  });

  protected readonly hoveredRelationship: WritableSignal<string | null> = linkedSignal({
    source: (): string | null => this.workspace.store.currentNodeId(),
    computation: (): null => null,
  });
  private readonly relationshipRows: Signal<readonly RelationshipRowComponent[]> = viewChildren(RelationshipRowComponent);
  protected readonly highlightedRelations: Signal<ReadonlySet<string>> = computed((): ReadonlySet<string> => {
    if (this.editing.section() !== 'relationships') return this.shapeEditor()?.highlightedRelations() ?? new Set();

    const activeRow: RelationshipRowComponent | undefined = this.relationshipRows().find(
      (row: RelationshipRowComponent): boolean => row.isFocusedOrOpen(),
    );
    const relationId: string | null = activeRow?.relation().id ?? this.hoveredRelationship();

    return relationId ? new Set([relationId]) : new Set();
  });

  protected readonly guardProperties: () => boolean = (): boolean => this.canRunAction();

  public constructor() {
    this.initializeSuggestionPanelMotion();
    const openingSelection: ReturnType<PropertyEditingService['current']> = this.editing.current();
    const openingFocus: ReturnType<typeof afterEveryRender> = afterEveryRender((): void => {
      if (
        this.editing.current() !== openingSelection ||
        this.editing.section() !== 'properties' ||
        !openingSelection?.attributeId
      ) {
        openingFocus.destroy();
        this.focusScreenHeading();

        return;
      }

      if (this.focusSelectedProperty(true)) openingFocus.destroy();
    });

    this.registerEditorFocus();
    this.destroyRef.onDestroy((): void => {
      this.lifetime.abort();
    });
    effect((): void => {
      if (!this.editing.isChangingNode() && !this.editing.current()) this.editing.close();
    });
  }

  private registerEditorFocus(): void {
    afterEveryRender((): void => {
      const target: ReturnType<PropertyEditingService['relationshipFocus']> = this.editing.relationshipFocus();

      if (!target || this.editing.section() !== 'relationships') return;

      const row: RelationshipRowComponent | undefined = this.relationshipRows().find(
        (entry: RelationshipRowComponent): boolean => entry.relation().id === target.relationId,
      );

      if (row?.focusRelationship()) this.editing.relationshipFocus.set(null);
    });
    this.registerAnnotationFocus();
    afterEveryRender((): void => {
      const target: ReturnType<PropertyEditingService['shapePropertyFocus']> = this.editing.shapePropertyFocus();

      if (!target || this.editing.section() !== 'shapes') return;

      if (this.shapeEditor()?.focusProperty(target.shapeId, target.attributeId)) this.editing.shapePropertyFocus.set(null);
    });
    afterEveryRender((): void => {
      const attributeId: string | null = this.editing.propertyFocus();

      if (!attributeId || this.editing.section() !== 'properties') return;

      if (this.propertyList()?.focusProperty(attributeId, true)) this.editing.propertyFocus.set(null);
    });
  }

  private registerAnnotationFocus(): void {
    afterEveryRender((): void => {
      const id: string | null = this.editing.annotationFocus();

      if (id && this.editing.section() === 'shapes' && this.shapeEditor()?.focusAnnotation(id))
        this.editing.annotationFocus.set(null);
    });
  }

  protected inspectRelationshipEndpoint(nodeId: string): void {
    const context: WorkspaceContext | null = this.workspace.context();

    if (context && nodeId !== this.workspace.store.currentNodeId()) {
      this.inspectNode({ projectId: context.projectId, levelIndex: this.workspace.store.currentLevelIndex(), nodeId });
    }
  }

  protected addSuggestedProperties(inputs: readonly AttributeInput[]): void {
    if (!this.workspace.queries.isNodeEditable()) return;

    const nodeId: string | null = this.workspace.store.currentNodeId();
    const context: WorkspaceContext | null = this.workspace.context();

    if (!nodeId || !context) return;

    this.runWithCleanDraft(async (): Promise<void> => {
      const apply: () => Promise<void> = async (): Promise<void> => {
        const properties: readonly Attribute[] | null = await this.sharing.create(nodeId, inputs);

        if (
          !properties ||
          this.destroyRef.destroyed ||
          !this.workspace.isCurrent(context) ||
          this.workspace.store.currentNodeId() !== nodeId
        )
          return;

        this.selectOwnProperty(properties[0]?.id ?? null);
        this.focusDetail(true);
      };

      if (!this.sharing.needsConfirmation(nodeId, inputs)) {
        await this.runPendingAction(apply);

        return;
      }

      this.isAddingSuggestions.set(true);

      try {
        await apply();
      } finally {
        this.isAddingSuggestions.set(false);
      }
    });
  }

  protected removeRelationship(relationId: string): void {
    this.runWithCleanDraft((): void => this.relationEditing.remove(relationId));
  }

  protected manageDataTypes(typeRef?: string): void {
    this.runWithCleanDraft((): void => {
      const modelId: string | undefined = this.workspace.store.currentModel()?.id;

      if (!modelId) return;

      this.dialogs.open(DataTypesDialog, {
        headerKey: 'editor.dataTypes.settings',
        size: 'settings',
        inputValues: { modelId, typeRef },
      });
    });
  }

  protected switchSection(value: unknown): void {
    if (value === this.editing.section()) return;

    if (value !== 'properties' && value !== 'shapes' && value !== 'relationships') return;

    if (value === 'shapes' && !this.areAnnotationsVisible()) return;

    if (!this.canRunAction()) return;

    this.rememberAnnotationSelection();
    this.hoveredRelationship.set(null);
    this.editing.setSection(value);

    if (value === 'shapes')
      afterNextRender(
        (): void => {
          this.restoreAnnotationSelection();
        },
        { injector: this.injector },
      );
  }

  private initializeSuggestionPanelMotion(): void {
    effect((): void => {
      const panel: PropertySuggestionsComponent | undefined = this.propertySuggestions();
      const nodeId: string | null = this.workspace.store.currentNodeId();
      const levelIndex: number = this.workspace.store.currentLevelIndex();
      const changingNode: boolean = this.areControlsUnavailable();

      this.suggestionsReady.set(false);

      if (!panel || !nodeId || changingNode) return;

      afterNextRender(
        (): void => {
          if (
            this.propertySuggestions() !== panel ||
            this.areControlsUnavailable() ||
            this.workspace.store.currentNodeId() !== nodeId ||
            this.workspace.store.currentLevelIndex() !== levelIndex
          )
            return;

          // Commit this node's initial panel size before enabling later availability transitions.
          this.element.nativeElement.querySelector('.property-reserved-panel')?.getBoundingClientRect();
          this.suggestionsReady.set(true);
        },
        { injector: this.injector },
      );
    });
  }

  protected activateAnnotations(): void {
    this.editing.setSection('shapes');
  }

  public close(): void {
    void this.runAction(async (): Promise<void> => {
      await this.propertyList()?.savePendingChanges();
      await this.shapeEditor()?.savePendingProperties();

      this.propertyList()?.discardInvalidDrafts();
      this.runWithCleanDraft((): void => this.editing.close());
    });
  }

  protected handleShortcut(event: KeyboardEvent): void {
    if (isShortcutEventBlocked(event) || !this.editing.isOpen() || this.dialogs.current()) return;

    const action: ReturnType<ShortcutService['resolve']> = this.shortcuts.resolve(event);

    if (action === 'undo' || action === 'redo' || action === 'redoAlternative') {
      event.preventDefault();
      this.restoreModelHistory(action === 'undo' ? 'undo' : 'redo');
    } else if (action && this.neighbourhood()?.handleShortcut(action)) {
      event.preventDefault();
    }
  }

  protected restoreModelHistory(direction: 'undo' | 'redo'): void {
    const section: ReturnType<PropertyEditingService['section']> = this.editing.section();
    const available: boolean = this.modelHistory.canRestoreCurrentNode(direction, section);

    if (!available || this.dialogs.current()) return;

    this.runWithCleanDraft((): Promise<void> => this.workspace.actions[direction](true, section));
  }

  public handleEscape(event: Event): void {
    if (this.dialogs.current()) return;

    event.preventDefault();
    event.stopPropagation();

    if (this.interactions.current().phase === 'executing' || this.feedback.cancelCurrent()) return;

    this.close();
  }

  protected inspectRefinement(refinement: NodeDefinition): void {
    const projectId: string | undefined = this.workspace.context()?.projectId;
    const levelIndex: number | undefined = this.projects.recordsByModelId().get(refinement.modelId)?.levelIndex;

    if (!projectId || levelIndex === undefined) return;

    const location: WorkspaceLocation = { projectId, levelIndex, nodeId: refinement.node.id };

    this.inspectNode(location);
  }

  protected inspectNode(location: WorkspaceLocation): void {
    this.runWithCleanDraft((): Promise<void> =>
      this.changeNode((): Promise<boolean> => this.editing.inspect(location), {
        onNavigated: (): void => this.sourceReturn.set(null),
      }),
    );
  }

  protected inspectNodeSource(location: WorkspaceLocation): void {
    this.inspectSource(location);
  }

  protected inspectPropertySource(property: InheritedAttribute): void {
    const projectId: string | undefined = this.workspace.context()?.projectId;

    if (!projectId) return;

    const location: WorkspaceLocation = { projectId, levelIndex: property.levelIndex, nodeId: property.nodeId };

    this.inspectSource(location, property);
  }

  private inspectSource(location: WorkspaceLocation, property?: InheritedAttribute): void {
    this.runWithCleanDraft((): Promise<void> => {
      const current: NodeSelection | null = this.editing.current();
      const bookmark: SourceReturn | null = this.sourceReturn();
      const origin: SourceReturn | null =
        bookmark && !this.matchesSelection(bookmark.selection, current) ? bookmark : this.captureSourceReturn(property);

      return this.changeNode((): Promise<boolean> => this.editing.inspect(location, property?.attribute.id), {
        focusProperty: !!property,
        onNavigated: (): void => {
          this.sourceReturn.set(origin);

          if (property) this.editing.setSection('properties');
        },
      });
    });
  }

  private captureSourceReturn(property?: InheritedAttribute): SourceReturn | null {
    const selection: NodeSelection | null = this.editing.current();

    if (!selection) return null;

    const annotation: AnnotationSourceSelection | undefined = this.shapeEditor()?.captureSourceSelection();
    const target: SourceReturn['target'] | null = annotation
      ? { kind: 'annotation', selection: annotation }
      : property
        ? { kind: 'property', property }
        : null;

    return target ? { selection, target } : null;
  }

  private matchesSelection(selection: NodeSelection, other: NodeSelection | null): boolean {
    return (
      other !== null &&
      selection.modelId === other.modelId &&
      selection.nodeId === other.nodeId &&
      selection.attributeId === other.attributeId
    );
  }

  protected forwardToNode(): void {
    this.travelNode('forward');
  }

  protected backToNode(): void {
    this.travelNode('back');
  }

  private travelNode(direction: 'back' | 'forward'): void {
    this.runWithCleanDraft((): Promise<void> => {
      const destination: NodeSelection | undefined = (direction === 'back' ? this.editing.previous() : this.editing.next())
        ?.selection;
      const origin: SourceReturn | null = this.sourceReturn();
      const target: SourceReturn['target'] | null =
        origin && this.matchesSelection(origin.selection, destination ?? null) ? origin.target : null;

      return this.changeNode((): Promise<boolean> => this.editing[direction](), {
        restoreFocus: (): boolean => {
          if (!target) return false;

          return target.kind === 'annotation'
            ? (this.shapeEditor()?.restoreSourceSelection(target.selection) ?? false)
            : (this.propertyList()?.focusInheritedSource(target.property) ?? false);
        },
      });
    });
  }

  protected remove(property: Attribute): void {
    this.runWithCleanDraft((): void => {
      this.interactions.assertCanMutate();
      const nodeId: string | null = this.workspace.store.currentNodeId();
      const context: WorkspaceContext | null = this.workspace.context();

      if (!nodeId || !context) return;

      const options: ConfirmationOptions = {
        title: this.translations.translate('editor.removeProperty'),
        message: { key: 'editor.confirmRemoveProperty', params: { name: property.name } },
        buttons: [
          [
            { label: this.translations.translate('common.cancel') },
            {
              label: this.translations.translate('editor.removeProperty'),
              severity: 'error',
              click: (): Promise<void> => this.confirmRemoval(property, nodeId, context),
            },
          ],
        ],
      };

      this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });
    });
  }

  protected duplicate(property: Attribute): void {
    this.runWithCleanDraft((): Promise<void> => this.duplicateProperty(property));
  }

  private async confirmRemoval(property: Attribute, nodeId: string, context: WorkspaceContext): Promise<void> {
    if (!this.isCurrentNode(context, nodeId)) return;

    const properties: readonly Attribute[] = this.properties();
    const index: number = properties.findIndex((item: Attribute): boolean => item.id === property.id);
    const nextId: string | undefined = properties[index + 1]?.id ?? properties[index - 1]?.id;

    await this.workspace.actions.removeAttribute(nodeId, property.id);

    if (!this.isCurrentNode(context, nodeId)) return;

    this.editing.select(nextId);
  }

  private isCurrentNode(context: WorkspaceContext, nodeId: string): boolean {
    return !this.destroyRef.destroyed && this.workspace.isCurrent(context) && this.workspace.store.currentNodeId() === nodeId;
  }

  private async changeNode(action: () => Promise<boolean>, options: NodeChangeOptions = {}): Promise<void> {
    if (this.isActionPending()) return;

    this.rememberAnnotationSelection();
    this.isSwitchingNode.set(true);

    try {
      this.lifetime.signal.throwIfAborted();
      const navigated: boolean = await action();

      this.lifetime.signal.throwIfAborted();

      if (navigated) {
        this.isDetailVisible.set(true);
        options.onNavigated?.();
      }

      await this.waitForRender();
      this.lifetime.signal.throwIfAborted();

      if (!navigated) return;

      if (this.restoreAnnotationSelection() || options.restoreFocus?.()) return;

      if (options.focusProperty) this.focusDetail(true);
      else this.focusScreenHeading();
    } catch (error: unknown) {
      if (!this.destroyRef.destroyed) this.projects.reportError(error);
    } finally {
      this.isSwitchingNode.set(false);
    }
  }

  private rememberAnnotationSelection(): void {
    const editor: ShapeEditorComponent | undefined = this.shapeEditor();

    if (editor) this.editing.rememberAnnotation(editor.captureSourceSelection() ?? null);
  }

  private restoreAnnotationSelection(): boolean {
    const annotation: AnnotationSourceSelection | null | undefined = this.editing.current()?.annotation;

    return !!annotation && (this.shapeEditor()?.restoreSourceSelection(annotation) ?? false);
  }

  private waitForRender(): Promise<void> {
    return new Promise((resolve: (value: void | PromiseLike<void>) => void): void => {
      const render: ReturnType<typeof afterNextRender> = afterNextRender(
        (): void => {
          unregister();
          resolve();
        },
        { injector: this.injector },
      );
      const unregister: () => void = this.destroyRef.onDestroy((): void => {
        render.destroy();
        resolve();
      });
    });
  }

  private async duplicateProperty(property: Attribute): Promise<void> {
    const nodeId: string | null = this.workspace.store.currentNodeId();
    const context: WorkspaceContext | null = this.workspace.context();

    if (!nodeId || !context) return;

    await this.runPendingAction(async (): Promise<void> => {
      const copy: Attribute = await this.workspace.actions.duplicateAttribute(nodeId, property.id);

      if (this.destroyRef.destroyed || !this.workspace.isCurrent(context) || this.workspace.store.currentNodeId() !== nodeId)
        return;

      this.selectOwnProperty(copy.id);
      this.focusDetail(true);
    });
  }

  private async runPendingAction(action: () => Promise<void>): Promise<boolean> {
    const completed: boolean = await this.dialogs.run(action, { closeOnSuccess: false });
    const error: string | null = this.dialogs.error();

    if (!error) return completed;

    this.projects.reportError(new Error(error));
    this.dialogs.error.set(null);

    return false;
  }

  private selectOwnProperty(attributeId: string | null): void {
    this.editing.setSection('properties');
    this.isDetailVisible.set(true);
    this.editing.select(attributeId);
  }

  private runWithCleanDraft(action: () => void | Promise<void>): void {
    if (this.canRunAction()) void this.runAction(action);
  }

  private canRunAction(): boolean {
    if (this.isActionPending() || this.propertyList()?.guardLeave() === false || this.shapeEditor()?.canLeave() === false)
      return false;

    return true;
  }

  private async runAction(action: () => void | Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error: unknown) {
      if (!this.destroyRef.destroyed) this.projects.reportError(error);
    }
  }

  private focusScreenHeading(): void {
    this.element.nativeElement.querySelector<HTMLElement>('[data-property-screen-heading]')?.focus({ preventScroll: true });
  }

  private focusSelectedProperty(selectName: boolean = false): boolean {
    const propertyId: string | null | undefined = this.editing.current()?.attributeId;
    const list: PropertyListComponent | undefined = this.propertyList();

    if (!propertyId || !list) return false;

    return list.focusProperty(propertyId, selectName);
  }

  private focusDetail(selectName: boolean = false): void {
    if (this.destroyRef.destroyed) return;

    afterNextRender(
      (): void => {
        if (this.destroyRef.destroyed) return;

        const host: HTMLElement = this.element.nativeElement;

        if (this.focusSelectedProperty(selectName)) return;

        const target: HTMLElement | null =
          host.querySelector<HTMLElement>('.property-detail [aria-invalid="true"]') ??
          host.querySelector<HTMLElement>('.property-detail input:not(:disabled)') ??
          host.querySelector<HTMLElement>('.property-detail');

        target?.focus();

        if (selectName && target instanceof HTMLInputElement) {
          queueMicrotask((): void => {
            if (!this.destroyRef.destroyed && target.ownerDocument.activeElement === target) target.select();
          });
        }
      },
      { injector: this.injector },
    );
  }
}
