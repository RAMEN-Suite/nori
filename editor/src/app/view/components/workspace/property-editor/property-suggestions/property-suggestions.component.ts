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
import { type AttributeInput, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RAMEN_MODEL } from '@ramen-suite/core/ramen';
import { TooltipDirective } from '../../../../../directives/tooltip.directive';
import { ApplicationState } from '../../../../../states/application.state';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';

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
  template: `
    <section
      *transloco="let t"
      class="flex h-full min-w-0 flex-col gap-2"
      [attr.aria-label]="t('editor.propertySuggestions.title')"
    >
      <header class="flex min-w-0 shrink-0 flex-col gap-0.5">
        <h2 class="text-base-content/60 flex items-center gap-2 text-sm font-medium">
          <svg lucideLightbulb class="size-4 shrink-0" aria-hidden="true"></svg>
          {{ t('editor.propertySuggestions.title') }}
        </h2>
      </header>
      <div class="flex min-h-0 min-w-0 flex-1 items-center gap-2">
        <button
          suiButton
          type="button"
          size="xs"
          severity="neutral"
          variant="text"
          shape="circle"
          class="shrink-0"
          [disabled]="page() === 0"
          [attr.aria-label]="t('editor.propertySuggestions.previous')"
          (click)="movePage(-1)"
        >
          <svg lucideChevronLeft class="size-4" aria-hidden="true"></svg>
        </button>
        <div
          class="suggestion-viewport relative h-14 min-w-0 flex-1 overflow-hidden"
          tabindex="0"
          (keydown.arrowleft)="onArrow($event, -1)"
          (keydown.arrowright)="onArrow($event, 1)"
          (pointerdown)="startSwipe($event)"
          (pointerup)="endSwipe($event)"
          (pointercancel)="swipeStart.set(null)"
        >
          @for (view of renderedView() ? [renderedView()!] : []; track view.key) {
            <div
              class="suggestion-context grid h-14 w-full grid-cols-4 items-center gap-2"
              #suggestionGroup
              [attr.data-page]="view.page"
            >
              @if (!view.items.length) {
                <p class="absolute inset-0 grid place-items-center text-center text-xs leading-4 text-(--color-base-content)/40">
                  {{ t('editor.propertySuggestions.none') }}
                </p>
              }
              @for (suggestion of view.items; track suggestion.id; let index = $index) {
                <button
                  suiButton
                  type="button"
                  size="sm"
                  severity="neutral"
                  variant="soft"
                  class="suggestion-item h-14 w-full max-w-64 min-w-0 justify-start gap-2.5 overflow-hidden px-4 py-2 text-left"
                  [attr.data-suggestion-id]="suggestion.id"
                  [style.grid-column]="index + 1"
                  [style.grid-row]="1"
                  [disabled]="!isEditable()"
                  [noriTooltip]="t('editor.propertySuggestions.adds', { properties: propertyNames(suggestion) })"
                  [noriTooltipSuspended]="disabled()"
                  placement="bottom"
                  [showDelay]="600"
                  [offset]="10"
                  (click)="addSuggestion(suggestion)"
                >
                  @switch (suggestion.id) {
                    @case ('provenance') {
                      <svg lucideFingerprintPattern class="text-base-content/60 size-4 shrink-0" aria-hidden="true"></svg>
                    }
                    @case ('text') {
                      <svg lucideType class="text-base-content/60 size-4 shrink-0" aria-hidden="true"></svg>
                    }
                    @case ('language') {
                      <svg lucideLanguages class="text-base-content/60 size-4 shrink-0" aria-hidden="true"></svg>
                    }
                    @case ('format') {
                      <svg lucideFileCode class="text-base-content/60 size-4 shrink-0" aria-hidden="true"></svg>
                    }
                    @case ('image') {
                      <svg lucideImage class="text-base-content/60 size-4 shrink-0" aria-hidden="true"></svg>
                    }
                  }
                  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span class="truncate text-xs font-medium">{{ t('editor.propertySuggestions.' + suggestion.id) }}</span>
                    <span class="text-base-content/65 truncate text-[0.625rem] leading-3.5 font-normal">{{
                      t('editor.propertySuggestions.' + suggestion.id + 'Hint')
                    }}</span>
                  </span>
                  <svg lucidePlus class="size-3.5 shrink-0" aria-hidden="true"></svg>
                </button>
              }
            </div>
          }
        </div>
        <button
          suiButton
          type="button"
          size="xs"
          severity="neutral"
          variant="text"
          shape="circle"
          class="shrink-0"
          [disabled]="page() >= pages().length - 1"
          [attr.aria-label]="t('editor.propertySuggestions.next')"
          (click)="movePage(1)"
        >
          <svg lucideChevronRight class="size-4" aria-hidden="true"></svg>
        </button>
      </div>
    </section>
  `,
})
export class PropertySuggestionsComponent {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly add: OutputEmitterRef<readonly AttributeInput[]> = output<readonly AttributeInput[]>();
  private readonly appearance: ApplicationState = inject(ApplicationState);
  private readonly injector: Injector = inject(Injector);
  private readonly group: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>('suggestionGroup');
  protected readonly renderedView: WritableSignal<SuggestionView | null> = signal(null);
  protected readonly isTransitioning: WritableSignal<boolean> = signal(false);
  private motionVersion: number = 0;
  private destroyed: boolean = false;
  private readonly animations: Set<Animation> = new Set();

  public constructor() {
    effect((): void => {
      const desired: SuggestionView = this.suggestionView();
      const motion: boolean = this.appearance.isMotionEnabled();
      untracked((): void => this.requestView(desired, motion));
    });
    inject(DestroyRef).onDestroy((): void => {
      this.destroyed = true;
      for (const animation of this.animations) animation.cancel();
      this.animations.clear();
    });
  }

  private requestView(view: SuggestionView, motion: boolean): void {
    const current: SuggestionView | null = this.renderedView();
    const sameRow: boolean = current?.key === view.key;
    const sameItems: boolean =
      current?.items.map((item): string => item.id).join() === view.items.map((item): string => item.id).join();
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
      elements.map((element): [string, DOMRect] => [element.dataset['suggestionId'] ?? '', element.getBoundingClientRect()]),
    );
  }

  private async moveItems(positions: ReadonlyMap<string, DOMRect>): Promise<void> {
    const elements: HTMLElement[] = [
      ...(this.group()?.nativeElement.querySelectorAll<HTMLElement>('[data-suggestion-id]') ?? []),
    ];
    const motions: Promise<Animation[]>[] = elements.map((element): Promise<Animation[]> => {
      const previous: DOMRect | undefined = positions.get(element.dataset['suggestionId'] ?? '');
      if (!previous) return Promise.resolve([]);
      const delta: number = previous.left - element.getBoundingClientRect().left;
      if (Math.abs(delta) < 0.5) return Promise.resolve([]);
      return this.play([element], [{ transform: `translateX(${delta}px)` }, { transform: 'translateX(0)' }], 240);
    });
    for (const completed of await Promise.all(motions)) this.release(completed);
  }

  private async play(elements: readonly HTMLElement[], frames: Keyframe[], duration: number): Promise<Animation[]> {
    const animations: Animation[] = elements.map((element): Animation => {
      const animation: Animation = element.animate(frames, { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
      this.animations.add(animation);
      return animation;
    });
    await Promise.allSettled(animations.map((animation): Promise<Animation> => animation.finished));
    return animations;
  }

  private release(animations: readonly Animation[]): void {
    for (const animation of animations) {
      animation.cancel();
      this.animations.delete(animation);
    }
  }

  private readonly existingPropertyNames: Signal<ReadonlySet<string>> = computed(
    () =>
      new Set([
        ...(this.workspace.queries.currentNode()?.attributes ?? []).map((attribute): string => attribute.name.toLowerCase()),
        ...[...this.workspace.queries.inheritedAttributes().values()].flatMap((items): string[] =>
          items.map((item): string => item.attribute.name.toLowerCase()),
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
        ].map((attribute): AttributeInput => ({ ...attribute, isReadOnly: true })),
      },
    ];
    if (
      this.workspace.queries
        .currentNodeChain()
        .some((item): boolean => item.modelId === RAMEN_MODEL.id && item.node.id === RAMEN_ELEMENT.CONTENT)
    ) {
      bundles.push(
        { id: 'text', properties: property('text', 'String') },
        { id: 'image', properties: property('url', typeRef(RAMEN_ELEMENT.URI)) },
        { id: 'language', properties: property('language', 'String', true) },
        { id: 'format', properties: property('format', 'String') },
      );
    }
    return bundles.filter((bundle): boolean => bundle.properties.length > 0);
  });
  private ramenType(id: string): string | undefined {
    return this.workspace.queries.dataTypeSuggestions().find((type) => type.modelId === RAMEN_MODEL.id && type.dataTypeId === id)
      ?.ref;
  }
  protected readonly suggestions: Signal<readonly PropertySuggestion[]> = linkedSignal({
    source: () => ({ busy: this.disabled(), items: this.availableSuggestions() }),
    computation: (source, previous): readonly PropertySuggestion[] => (source.busy && previous ? previous.value : source.items),
  });
  protected readonly suggestionNodeId: Signal<string | null> = linkedSignal({
    source: () => ({ busy: this.disabled(), nodeId: this.workspace.store.currentNodeId() }),
    computation: (source, previous): string | null => (source.busy && previous ? previous.value : source.nodeId),
  });
  protected readonly isEditable: Signal<boolean> = linkedSignal({
    source: () => ({ busy: this.disabled(), editable: this.workspace.queries.isNodeEditable() }),
    computation: (source, previous): boolean => (source.busy && previous ? previous.value : source.editable),
  });
  protected propertyNames(suggestion: PropertySuggestion): string {
    return suggestion.properties.map((property): string => property.name).join(', ');
  }

  protected addSuggestion(suggestion: PropertySuggestion): void {
    if (!this.disabled() && this.isEditable()) this.add.emit(suggestion.properties);
  }

  protected readonly pages: Signal<readonly (readonly PropertySuggestion[])[]> = computed(() => {
    const items: readonly PropertySuggestion[] = this.suggestions();
    return Array.from({ length: Math.max(1, Math.ceil(items.length / 4)) }, (_, index): readonly PropertySuggestion[] =>
      items.slice(index * 4, index * 4 + 4),
    );
  });
  protected readonly page: WritableSignal<number> = linkedSignal({
    source: () => ({ nodeId: this.suggestionNodeId(), count: this.pages().length }),
    computation: (source, previous): number =>
      source.nodeId === previous?.source.nodeId ? Math.min(previous.value, Math.max(0, source.count - 1)) : 0,
  });
  protected readonly suggestionView: Signal<SuggestionView> = computed((): SuggestionView => {
    const page: number = this.page();
    const items: readonly PropertySuggestion[] = this.pages()[page] ?? [];
    return { key: JSON.stringify([this.suggestionNodeId(), page]), page, items };
  });
  protected readonly swipeStart: WritableSignal<number | null> = signal(null);

  protected movePage(direction: number): void {
    this.page.update((page): number => Math.max(0, Math.min(this.pages().length - 1, page + direction)));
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
