import { afterNextRender, signal, type DestroyRef, type Injector, type Signal, type WritableSignal } from '@angular/core';

import { type AnnotationSourceSelection } from '../../../../models/annotation-source-selection';
import { type InheritedAttribute } from '../../../../models/workspace-details';
import { type WorkspaceLocation } from '../../../../models/workspace-location';
import { type ProjectService } from '../../../../services/projects/project.service';
import { type PropertyEditingService } from '../../../../services/workspace/editing/property-editing.service';

type NodeSelection = NonNullable<ReturnType<PropertyEditingService['current']>>;

interface SourceReturn {
  readonly selection: NodeSelection;
  readonly target:
    | { readonly kind: 'property'; readonly property: InheritedAttribute }
    | { readonly kind: 'annotation'; readonly selection: AnnotationSourceSelection };
}

export interface NodeChangeOptions {
  readonly focusProperty?: boolean;
  readonly onNavigated?: () => void;
  readonly restoreFocus?: () => boolean;
}

export type NavigationFocus =
  | { readonly kind: 'heading' }
  | { readonly kind: 'detail'; readonly selectName: boolean }
  | { readonly kind: 'inherited'; readonly property: InheritedAttribute }
  | { readonly kind: 'annotation'; readonly selection: AnnotationSourceSelection };

interface NavigationHost {
  readonly runWithCleanDraft: (action: () => void | Promise<void>) => void;
  readonly isBusy: () => boolean;
  readonly captureAnnotation: () => AnnotationSourceSelection | null | undefined;
  readonly focus: (target: NavigationFocus) => boolean;
  readonly revealDetail: () => void;
}
/** Owns source bookmarks, traversal and focus restoration for one node editor lifetime. */
export class NodeEditorNavigation {
  private readonly sourceReturn: WritableSignal<SourceReturn | null> = signal(null);
  private readonly lifetime: AbortController = new AbortController();
  private readonly isSwitchingNode: WritableSignal<boolean> = signal(false);
  public readonly isSwitching: Signal<boolean> = this.isSwitchingNode.asReadonly();
  public constructor(
    private readonly editing: PropertyEditingService,
    private readonly projects: ProjectService,
    private readonly injector: Injector,
    private readonly destroyRef: DestroyRef,
    private readonly host: NavigationHost,
  ) {
    destroyRef.onDestroy((): void => this.lifetime.abort());
  }

  public inspect(location: WorkspaceLocation): void {
    this.host.runWithCleanDraft((): Promise<void> =>
      this.change((): Promise<boolean> => this.editing.inspect(location), {
        onNavigated: (): void => this.sourceReturn.set(null),
      }),
    );
  }

  public inspectSource(location: WorkspaceLocation, property?: InheritedAttribute): void {
    this.host.runWithCleanDraft((): Promise<void> => {
      const current: NodeSelection | null = this.editing.current();
      const bookmark: SourceReturn | null = this.sourceReturn();
      const origin: SourceReturn | null =
        bookmark && !this.matchesSelection(bookmark.selection, current) ? bookmark : this.captureSourceReturn(property);

      return this.change((): Promise<boolean> => this.editing.inspect(location, property?.attribute.id), {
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

    const annotation: AnnotationSourceSelection | null | undefined = this.host.captureAnnotation();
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

  public travel(direction: 'back' | 'forward'): void {
    this.host.runWithCleanDraft((): Promise<void> => {
      const destination: NodeSelection | undefined = (direction === 'back' ? this.editing.previous() : this.editing.next())
        ?.selection;
      const origin: SourceReturn | null = this.sourceReturn();
      const target: SourceReturn['target'] | null =
        origin && this.matchesSelection(origin.selection, destination ?? null) ? origin.target : null;

      return this.change((): Promise<boolean> => this.editing[direction](), {
        restoreFocus: (): boolean => {
          if (!target) return false;

          return target.kind === 'annotation'
            ? this.host.focus({ kind: 'annotation', selection: target.selection })
            : this.host.focus({ kind: 'inherited', property: target.property });
        },
      });
    });
  }

  public async change(action: () => Promise<boolean>, options: NodeChangeOptions = {}): Promise<void> {
    if (this.host.isBusy()) return;

    this.rememberAnnotationSelection();
    this.isSwitchingNode.set(true);

    try {
      this.lifetime.signal.throwIfAborted();
      const navigated: boolean = await action();

      this.lifetime.signal.throwIfAborted();

      if (navigated) {
        this.host.revealDetail();
        options.onNavigated?.();
      }

      await this.waitForRender();
      this.lifetime.signal.throwIfAborted();

      if (!navigated) return;

      if (this.restoreAnnotationSelection() || options.restoreFocus?.()) return;

      if (options.focusProperty) this.host.focus({ kind: 'detail', selectName: true });
      else this.host.focus({ kind: 'heading' });
    } catch (error: unknown) {
      if (!this.destroyRef.destroyed) this.projects.reportError(error);
    } finally {
      this.isSwitchingNode.set(false);
    }
  }

  public rememberAnnotationSelection(): void {
    const annotation: AnnotationSourceSelection | null | undefined = this.host.captureAnnotation();

    // An unrendered annotation editor must not erase the bookmark from the previous section.
    if (annotation !== undefined) this.editing.rememberAnnotation(annotation);
  }

  public restoreAnnotationSelection(): boolean {
    const annotation: AnnotationSourceSelection | null | undefined = this.editing.current()?.annotation;

    return !!annotation && this.host.focus({ kind: 'annotation', selection: annotation });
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
}
