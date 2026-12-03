import {
  afterNextRender,
  DestroyRef,
  type ElementRef,
  Injector,
  effect,
  untracked,
  viewChild,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
  type WritableSignal,
} from '@angular/core';

import { TranslocoDirective } from '@jsverse/transloco';
import {
  LucideChevronLeft,
  LucideChevronRight,
  LucideFingerprintPattern,
  LucideImage,
  LucideLightbulb,
  LucideLanguages,
  LucideFileCode,
  LucidePlus,
  LucideType,
} from '@lucide/angular';
import { Button } from '@sushi-kit/angular';
import { type AttributeInput, type Node, type Attribute, type DataTypeSuggestion } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RAMEN_MODEL } from '@ramen-suite/core/ramen';

import { TooltipDirective } from '../../../../../directives/tooltip.directive';
import { ApplicationState } from '../../../../../states/application.state';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { type InheritedAttribute, type NodeDefinition } from '../../../../../models/workspace-details';

const SUGGESTION_MIN_WIDTH: number = 240;
const SUGGESTION_GAP: number = 8;
const MAX_SUGGESTIONS_PER_PAGE: number = 4;

interface SuggestionView {
  readonly key: string;
  readonly page: number;
  readonly items: readonly PropertySuggestion[];
}

interface PropertySuggestion {
  readonly id: string;
  readonly properties: readonly AttributeInput[];
}

/** Small property bundles; adding one declares fields, without claiming automatic value generation. */
@Component({
  selector: 'nori-property-suggestions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoDirective,
    TooltipDirective,
    Button,
    LucideChevronLeft,
    LucideChevronRight,
    LucideFingerprintPattern,
    LucideImage,
    LucideLightbulb,
    LucideLanguages,
    LucideFileCode,
    LucidePlus,
    LucideType,
  ],
  host: {
    class: 'block h-full min-w-0 px-5.5 py-3',
    '[inert]': 'disabled() || isTransitioning()',
    '[attr.aria-busy]': 'disabled() ? true : null',
  },
  styleUrl: './property-suggestions.component.scss',
  templateUrl: './property-suggestions.component.html',
})
export class PropertySuggestionsComponent {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly add: OutputEmitterRef<readonly AttributeInput[]> = output<readonly AttributeInput[]>();
  private readonly appearance: ApplicationState = inject(ApplicationState);
  private readonly injector: Injector = inject(Injector);
  private readonly viewport: Signal<ElementRef<HTMLElement> | undefined> =
    viewChild<ElementRef<HTMLElement>>('suggestionViewport');
  protected readonly pageSize: WritableSignal<number> = signal(MAX_SUGGESTIONS_PER_PAGE);
  private readonly group: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>('suggestionGroup');
  protected readonly renderedView: WritableSignal<SuggestionView | null> = signal(null);
  protected readonly isTransitioning: WritableSignal<boolean> = signal(false);
  private motionVersion: number = 0;
  private destroyed: boolean = false;
  private readonly animations: Set<Animation> = new Set();

  private readonly existingPropertyNames: Signal<ReadonlySet<string>> = computed(
    (): Set<string> =>
      new Set([
        ...(this.workspace.queries.currentNode()?.attributes ?? []).map((attribute: Attribute): string =>
          attribute.name.toLowerCase(),
        ),
        ...[...this.workspace.queries.inheritedAttributes().values()].flatMap((items: readonly InheritedAttribute[]): string[] =>
          items.map((item: InheritedAttribute): string => item.attribute.name.toLowerCase()),
        ),
      ]),
  );
  private readonly availableSuggestions: Signal<readonly PropertySuggestion[]> = computed((): readonly PropertySuggestion[] => {
    const node: Node | null = this.workspace.queries.currentNode();

    if (!node) return [];

    const existing: ReadonlySet<string> = this.existingPropertyNames();
    const typeRef: (id: string) => string | undefined = (id: string): string | undefined => this.ramenType(id);
    const property: (name: string, typeId: string | undefined, multiple?: boolean) => AttributeInput[] = (
      name: string,
      typeId: string | undefined,
      multiple: boolean = false,
    ): AttributeInput[] =>
      typeId && !existing.has(name.toLowerCase())
        ? [{ name, typeId, bounds: { lowerBound: 0, upperBound: multiple ? -1 : 1 } }]
        : [];
    const bundles: PropertySuggestion[] = [
      {
        id: 'provenance',
        properties: [
          ...property('creator', typeRef(RAMEN_ELEMENT.URI)),
          ...property('created', typeRef(RAMEN_ELEMENT.DATE_TIME)),
          ...property('modified', typeRef(RAMEN_ELEMENT.DATE_TIME)),
        ].map((attribute: AttributeInput): AttributeInput => ({ ...attribute, isReadOnly: true })),
      },
    ];

    if (
      this.workspace.queries
        .currentNodeChain()
        .some((item: NodeDefinition): boolean => item.modelId === RAMEN_MODEL.id && item.node.id === RAMEN_ELEMENT.CONTENT)
    ) {
      bundles.push(
        { id: 'text', properties: property('text', 'String') },
        { id: 'image', properties: property('url', typeRef(RAMEN_ELEMENT.URI)) },
        { id: 'language', properties: property('language', 'String', true) },
        { id: 'format', properties: property('format', 'String') },
      );
    }

    return bundles.filter((bundle: PropertySuggestion): boolean => bundle.properties.length > 0);
  });
  protected readonly suggestions: Signal<readonly PropertySuggestion[]> = linkedSignal({
    source: (): { busy: boolean; items: readonly PropertySuggestion[] } => ({
      busy: this.disabled(),
      items: this.availableSuggestions(),
    }),
    computation: (
      source: NoInfer<{ busy: boolean; items: readonly PropertySuggestion[] }>,
      previous:
        | {
            source: NoInfer<{ busy: boolean; items: readonly PropertySuggestion[] }>;
            value: NoInfer<readonly PropertySuggestion[]>;
          }
        | undefined,
    ): readonly PropertySuggestion[] => (source.busy && previous ? previous.value : source.items),
  });
  public readonly hasSuggestions: Signal<boolean> = computed((): boolean => this.suggestions().length > 0);
  protected readonly suggestionNodeId: Signal<string | null> = linkedSignal({
    source: (): { busy: boolean; nodeId: string | null } => ({
      busy: this.disabled(),
      nodeId: this.workspace.store.currentNodeId(),
    }),
    computation: (
      source: NoInfer<{ busy: boolean; nodeId: string | null }>,
      previous: { source: NoInfer<{ busy: boolean; nodeId: string | null }>; value: string | null } | undefined,
    ): string | null => (source.busy && previous ? previous.value : source.nodeId),
  });
  protected readonly isEditable: Signal<boolean> = linkedSignal({
    source: (): { busy: boolean; editable: boolean } => ({
      busy: this.disabled(),
      editable: this.workspace.queries.isNodeEditable(),
    }),
    computation: (
      source: NoInfer<{ busy: boolean; editable: boolean }>,
      previous: { source: NoInfer<{ busy: boolean; editable: boolean }>; value: boolean } | undefined,
    ): boolean => (source.busy && previous ? previous.value : source.editable),
  });

  protected readonly pages: Signal<readonly (readonly PropertySuggestion[])[]> = computed(
    (): (readonly PropertySuggestion[])[] => {
      const items: readonly PropertySuggestion[] = this.suggestions();
      const pageSize: number = this.pageSize();

      return Array.from(
        { length: Math.max(1, Math.ceil(items.length / pageSize)) },
        (_: unknown, index: number): readonly PropertySuggestion[] => items.slice(index * pageSize, (index + 1) * pageSize),
      );
    },
  );
  protected readonly page: WritableSignal<number> = linkedSignal({
    source: (): { nodeId: string | null; count: number } => ({ nodeId: this.suggestionNodeId(), count: this.pages().length }),
    computation: (
      source: NoInfer<{ nodeId: string | null; count: number }>,
      previous: { source: NoInfer<{ nodeId: string | null; count: number }>; value: number } | undefined,
    ): number => (source.nodeId === previous?.source.nodeId ? Math.min(previous.value, Math.max(0, source.count - 1)) : 0),
  });
  protected readonly suggestionView: Signal<SuggestionView> = computed((): SuggestionView => {
    const page: number = this.page();
    const items: readonly PropertySuggestion[] = this.pages()[page] ?? [];

    return { key: JSON.stringify([this.suggestionNodeId(), page]), page, items };
  });
  protected readonly swipeStart: WritableSignal<number | null> = signal(null);

  public constructor() {
    effect((): void => {
      const desired: SuggestionView = this.suggestionView();
      const motion: boolean = this.appearance.isMotionEnabled();

      // Keep the last cards visible while the enclosing panel fades and collapses.
      if (!desired.items.length) return;

      untracked((): void => this.requestView(desired, motion));
    });
    afterNextRender((): void => this.observeWidth());
    inject(DestroyRef).onDestroy((): void => {
      this.destroyed = true;

      for (const animation of this.animations) animation.cancel();

      this.animations.clear();
    });
  }

  private observeWidth(): void {
    const viewport: HTMLElement | undefined = this.viewport()?.nativeElement;

    if (!viewport || typeof ResizeObserver === 'undefined') return;

    const observer: ResizeObserver = new ResizeObserver((entries: ResizeObserverEntry[]): void => {
      const width: number = entries[0]?.contentRect.width ?? 0;
      const count: number = Math.floor((width + SUGGESTION_GAP) / (SUGGESTION_MIN_WIDTH + SUGGESTION_GAP));

      this.pageSize.set(Math.max(1, Math.min(MAX_SUGGESTIONS_PER_PAGE, count)));
    });

    observer.observe(viewport);
    this.injector.get(DestroyRef).onDestroy((): void => observer.disconnect());
  }

  private requestView(view: SuggestionView, motion: boolean): void {
    const current: SuggestionView | null = this.renderedView();
    const sameRow: boolean = current?.key === view.key;
    const sameItems: boolean =
      current?.items.map((item: PropertySuggestion): string => item.id).join() ===
      view.items.map((item: PropertySuggestion): string => item.id).join();

    if (motion && sameRow && sameItems) {
      this.renderedView.set(view);

      return;
    }

    const positions: ReadonlyMap<string, DOMRect> = this.itemPositions();
    const version: number = ++this.motionVersion;

    for (const animation of this.animations) animation.cancel();

    this.animations.clear();
    this.renderedView.set(view);

    if (!motion || !sameRow || !positions.size || typeof Element.prototype.animate !== 'function') {
      this.isTransitioning.set(false);

      return;
    }

    this.isTransitioning.set(true);
    afterNextRender(
      (): void => {
        if (version !== this.motionVersion || this.destroyed) return;

        void this.moveItems(positions).finally((): void => {
          if (!this.destroyed && version === this.motionVersion) this.isTransitioning.set(false);
        });
      },
      { injector: this.injector },
    );
  }

  private itemPositions(): ReadonlyMap<string, DOMRect> {
    const elements: HTMLElement[] = [
      ...(this.group()?.nativeElement.querySelectorAll<HTMLElement>('[data-suggestion-id]') ?? []),
    ];

    return new Map(
      elements.map((element: HTMLElement): [string, DOMRect] => [
        element.dataset['suggestionId'] ?? '',
        element.getBoundingClientRect(),
      ]),
    );
  }

  private async moveItems(positions: ReadonlyMap<string, DOMRect>): Promise<void> {
    const elements: HTMLElement[] = [
      ...(this.group()?.nativeElement.querySelectorAll<HTMLElement>('[data-suggestion-id]') ?? []),
    ];
    const motions: Promise<Animation[]>[] = elements.map((element: HTMLElement): Promise<Animation[]> => {
      const previous: DOMRect | undefined = positions.get(element.dataset['suggestionId'] ?? '');

      if (!previous) return Promise.resolve([]);

      const delta: number = previous.left - element.getBoundingClientRect().left;

      if (Math.abs(delta) < 0.5) return Promise.resolve([]);

      return this.play([element], [{ transform: `translateX(${delta}px)` }, { transform: 'translateX(0)' }], 240);
    });

    for (const completed of await Promise.all(motions)) this.release(completed);
  }

  private async play(elements: readonly HTMLElement[], frames: Keyframe[], duration: number): Promise<Animation[]> {
    const animations: Animation[] = elements.map((element: HTMLElement): Animation => {
      const animation: Animation = element.animate(frames, { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });

      this.animations.add(animation);

      return animation;
    });

    await Promise.allSettled(animations.map((animation: Animation): Promise<Animation> => animation.finished));

    return animations;
  }

  private release(animations: readonly Animation[]): void {
    for (const animation of animations) {
      animation.cancel();
      this.animations.delete(animation);
    }
  }

  private ramenType(id: string): string | undefined {
    return this.workspace.queries
      .dataTypeSuggestions()
      .find((type: DataTypeSuggestion): boolean => type.modelId === RAMEN_MODEL.id && type.dataTypeId === id)?.ref;
  }

  protected propertyNames(suggestion: PropertySuggestion): string {
    return suggestion.properties.map((property: AttributeInput): string => property.name).join(', ');
  }

  protected addSuggestion(suggestion: PropertySuggestion): void {
    if (!this.disabled() && this.isEditable()) this.add.emit(suggestion.properties);
  }

  protected movePage(direction: number): void {
    this.page.update((page: number): number => Math.max(0, Math.min(this.pages().length - 1, page + direction)));
  }

  protected onArrow(event: Event, direction: number): void {
    if (this.pages().length <= 1) return;

    event.preventDefault();

    // Keep focus outside the page that becomes inert during the transition.
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();

    this.movePage(direction);
  }

  protected startSwipe(event: PointerEvent): void {
    this.swipeStart.set(event.pointerType === 'touch' ? event.clientX : null);
  }

  protected endSwipe(event: PointerEvent): void {
    const start: number | null = this.swipeStart();

    this.swipeStart.set(null);

    if (start !== null && Math.abs(event.clientX - start) >= 40) this.movePage(event.clientX < start ? 1 : -1);
  }
}
