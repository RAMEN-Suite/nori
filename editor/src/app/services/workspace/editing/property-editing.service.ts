import { Router } from '@angular/router';
import {
  afterNextRender,
  computed,
  inject,
  Injectable,
  Injector,
  signal,
  linkedSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';

import { type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT } from '@ramen-suite/core/ramen';

import { ApplicationState } from '../../../states/application.state';
import { features } from '../../../../environments/features';
import type { WorkspaceLocation } from '../../../models/workspace-location';
import { NavigationService } from '../../interaction/navigation.service';
import { ProjectService } from '../../projects/project.service';
import { DialogService } from '../../interaction/dialog.service';
import { WorkspaceService } from '../workspace.service';
import { type AnnotationSourceSelection } from '../../../models/annotation-source-selection';
import { type NodeDefinition } from '../../../models/workspace-details';

type PropertySection = 'properties' | 'shapes' | 'relationships';

export interface RelationshipFocus {
  readonly relationId: string;
}

interface PropertySelection {
  readonly modelId: string;
  readonly nodeId: string;
  readonly attributeId: string | null;
  readonly annotation?: AnnotationSourceSelection | null;
}

interface PropertyHistoryEntry {
  readonly url: string;
  readonly name: string;
  readonly selection: PropertySelection;
  readonly section: PropertySection;
}

/** Owns the node editing screen and its current node/property selection. */
@Injectable({ providedIn: 'root' })
export class PropertyEditingService {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly appearance: ApplicationState = inject(ApplicationState);
  private readonly injector: Injector = inject(Injector);
  private readonly navigation: NavigationService = inject(NavigationService);
  private readonly router: Router = inject(Router);
  private readonly projects: ProjectService = inject(ProjectService);

  private restoreTarget: HTMLElement | null = null;
  private session: number = 0;
  private exitTimer: number | null = null;
  private readonly isLeaving: WritableSignal<boolean> = signal(false);
  private readonly history: WritableSignal<readonly PropertyHistoryEntry[]> = signal([]);
  private readonly future: WritableSignal<readonly PropertyHistoryEntry[]> = signal([]);
  private readonly isNavigating: WritableSignal<boolean> = signal(false);

  private readonly selection: WritableSignal<PropertySelection | null> = signal<PropertySelection | null>(null);

  public readonly isClosing: Signal<boolean> = this.isLeaving.asReadonly();
  public readonly annotationEditingEnabled: boolean = features.annotationEditing;
  public readonly canEditAnnotations: Signal<boolean> = computed(
    (): boolean =>
      this.annotationEditingEnabled &&
      (this.workspace.queries.currentNode()?.id === RAMEN_ELEMENT.ANNOTATION ||
        this.workspace.queries
          .currentNodeChain()
          .some((base: NodeDefinition): boolean => base.node.id === RAMEN_ELEMENT.ANNOTATION)),
  );

  private readonly activeSection: WritableSignal<PropertySection> = linkedSignal({
    source: this.canEditAnnotations,
    computation: (available: boolean, previous?: { value: PropertySection }): PropertySection =>
      !available && previous?.value === 'shapes' ? 'properties' : (previous?.value ?? 'properties'),
  });

  public readonly section: Signal<PropertySection> = this.activeSection.asReadonly();
  public readonly isChangingNode: Signal<boolean> = this.isNavigating.asReadonly();
  public readonly previous: Signal<PropertyHistoryEntry | null> = computed(
    (): PropertyHistoryEntry | null => this.history().at(-1) ?? null,
  );

  public readonly next: Signal<PropertyHistoryEntry | null> = computed(
    (): PropertyHistoryEntry | null => this.future().at(-1) ?? null,
  );

  public readonly isOpen: Signal<boolean> = computed((): boolean => this.selection() !== null);

  public readonly current: Signal<PropertySelection | null> = computed((): PropertySelection | null => {
    const selection: PropertySelection | null = this.selection();

    if (!selection || !this.workspace.queries.currentNode()) return null;

    if (
      selection.modelId !== this.workspace.store.currentModel()?.id ||
      selection.nodeId !== this.workspace.store.currentNodeId()
    )
      return null;

    return selection;
  });

  public readonly propertyFocus: WritableSignal<string | null> = signal(null);
  public readonly annotationFocus: WritableSignal<string | null> = signal(null);
  public readonly shapePropertyFocus: WritableSignal<{ shapeId: string; attributeId: string } | null> = signal(null);
  public readonly relationshipFocus: WritableSignal<RelationshipFocus | null> = signal(null);

  public open(attributeId?: string | null, section: PropertySection = 'properties'): void {
    const modelId: string | undefined = this.workspace.store.currentModel()?.id;
    const nodeId: string | null = this.workspace.store.currentNodeId();

    if (!modelId || !nodeId || !this.workspace.queries.currentNode()) return;

    if (this.isOpen()) return;

    this.session++;
    this.restoreTarget = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    this.select(attributeId);
    this.setSection(section);
    this.dialogs.error.set(null);
  }

  public async openRelationship(reference: string, relationId: string): Promise<void> {
    const context: ReturnType<WorkspaceService['context']> = this.workspace.context();

    if (!context || this.isOpen()) return;

    const levelIndex: number = this.workspace.store.currentLevelIndex();
    const navigated: boolean = await this.navigation.navigateToLocation({
      projectId: context.projectId,
      levelIndex,
      nodeId: reference,
    });

    if (!navigated || !this.workspace.isCurrent(context) || this.workspace.store.currentNodeId() !== reference) return;

    this.relationshipFocus.set({ relationId });
    this.open(null, 'relationships');
  }

  public setSection(section: PropertySection): void {
    this.activeSection.set(section === 'shapes' && !this.canEditAnnotations() ? 'properties' : section);
  }

  public select(attributeId?: string | null): void {
    const modelId: string | undefined = this.workspace.store.currentModel()?.id;
    const nodeId: string | null = this.workspace.store.currentNodeId();

    if (!modelId || !nodeId) return;

    const previous: PropertySelection | null = this.selection();

    this.selection.set({
      annotation: previous?.modelId === modelId && previous.nodeId === nodeId ? previous.annotation : null,
      modelId,
      nodeId,
      attributeId: attributeId === undefined ? (this.workspace.queries.currentNode()?.attributes[0]?.id ?? null) : attributeId,
    });
  }

  public rememberAnnotation(annotation: AnnotationSourceSelection | null): void {
    this.selection.update((current: PropertySelection | null): PropertySelection | null =>
      current ? { ...current, annotation } : null,
    );
  }

  public close(): void {
    if (!this.isOpen() || this.dialogs.isPending() || this.isClosing()) return;

    const motion: boolean = this.appearance.isMotionEnabled();

    if (!motion) {
      this.finishClose();

      return;
    }

    this.isLeaving.set(true);
    this.exitTimer = window.setTimeout((): void => this.finishClose(), 100);
  }

  private finishClose(): void {
    if (this.exitTimer !== null) window.clearTimeout(this.exitTimer);

    this.exitTimer = null;
    this.isLeaving.set(false);
    this.session++;
    this.selection.set(null);
    this.relationshipFocus.set(null);
    this.shapePropertyFocus.set(null);
    this.annotationFocus.set(null);
    this.propertyFocus.set(null);
    this.history.set([]);
    this.future.set([]);
    this.dialogs.error.set(null);
    const target: HTMLElement | null = this.restoreTarget;

    this.restoreTarget = null;
    afterNextRender(
      (): void => {
        if (target?.isConnected && !this.isOpen()) target.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  public closeOnNavigation(): void {
    if (!this.isNavigating() && this.isOpen()) this.finishClose();
  }

  public async inspect(location: WorkspaceLocation, attributeId?: string): Promise<boolean> {
    const selection: PropertySelection | null = this.current();
    const node: Node | null = this.workspace.queries.currentNode();

    if (!selection || !node || this.workspace.context()?.projectId !== location.projectId) return false;

    const ownerId: string | undefined = this.workspace.queries.nodeOwner()?.gmodel.id;
    const entry: PropertyHistoryEntry = { url: this.router.url, name: node.name, selection, section: this.section() };
    const navigated: boolean = await this.navigate(
      (): Promise<boolean> =>
        this.navigation.navigateToLocation({
          projectId: location.projectId,
          levelIndex: location.levelIndex,
          nodeId: location.nodeId,
        }),
      attributeId,
    );

    if (
      navigated &&
      (this.workspace.queries.currentNode()?.id !== node.id || this.workspace.queries.nodeOwner()?.gmodel.id !== ownerId)
    ) {
      this.history.update((history: readonly PropertyHistoryEntry[]): PropertyHistoryEntry[] => [...history, entry]);
      this.future.set([]);
    }

    return navigated;
  }

  public back(): Promise<boolean> {
    return this.travel(this.history, this.future);
  }

  public forward(): Promise<boolean> {
    return this.travel(this.future, this.history);
  }

  private async travel(
    source: WritableSignal<readonly PropertyHistoryEntry[]>,
    destination: WritableSignal<readonly PropertyHistoryEntry[]>,
  ): Promise<boolean> {
    const entry: PropertyHistoryEntry | undefined = source().at(-1);
    const selection: PropertySelection | null = this.current();
    const name: string | undefined = this.workspace.queries.currentNode()?.name;

    if (!entry || !selection || !name) return false;

    const current: PropertyHistoryEntry = { url: this.router.url, name, selection, section: this.section() };
    const navigated: boolean = await this.navigate(
      (): Promise<boolean> => this.navigation.navigateToUrl(entry.url),
      entry.selection.attributeId,
    );

    if (navigated) {
      this.rememberAnnotation(entry.selection.annotation ?? null);
      this.setSection(entry.section);
      source.update((entries: readonly PropertyHistoryEntry[]): PropertyHistoryEntry[] => entries.slice(0, -1));
      destination.update((entries: readonly PropertyHistoryEntry[]): PropertyHistoryEntry[] => [...entries, current]);
    }

    return navigated;
  }

  private async navigate(action: () => Promise<boolean>, attributeId?: string | null): Promise<boolean> {
    const session: number = this.session;
    const projectId: string | undefined = this.workspace.context()?.projectId;

    if (!this.isOpen() || !projectId || this.dialogs.isPending() || this.isNavigating()) return false;

    this.isNavigating.set(true);

    try {
      if (!(await action()) || this.session !== session || this.workspace.context()?.projectId !== projectId) return false;

      if (!this.workspace.queries.currentNode()) return false;

      this.select(attributeId);
      this.dialogs.error.set(null);

      return true;
    } catch (error: unknown) {
      this.projects.reportError(error);

      return false;
    } finally {
      this.isNavigating.set(false);
    }
  }
}
