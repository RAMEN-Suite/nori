import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  effect,
  type InputSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';

import { TranslocoDirective, translateSignal } from '@jsverse/transloco';
import { LucideArrowRight, LucideSearch, LucideX, LucideBox, LucideSpline, LucideLayers, LucideList } from '@lucide/angular';
import { DialogHeader, Button, List, ListItemTemplate } from '@sushi-kit/angular';

import {
  type AffectedProperty,
  type AffectedLevel,
  type AffectedModelLevel,
  type AffectedNode,
  type AffectedRelation,
} from '../../../../../utils/removal-summary';
import { ScrollOverflowDirective } from '../../../../../directives/scroll-overflow.directive';
import { type WorkspaceLocation } from '../../../../../models/workspace-location';
import { type ConfirmationMessage } from '../../../../../models/confirmation-message';
import { DialogService } from '../../../../../services/interaction/dialog.service';
import { RemovalReviewService } from '../../../../../services/workspace/workflows/removal-review.service';
import { ScrollHintsComponent } from '../../../shared/scroll-hints/scroll-hints.component';

const EMPHASISED_PARAMETER_PATTERN: RegExp = /(\uFFF0[^\uFFF1]+\uFFF1)/u;

export type { AffectedNode } from '../../../../../utils/removal-summary';

interface MessagePart {
  readonly text: string;
  readonly emphasised: boolean;
}

type AffectedItem = AffectedNode | AffectedRelation | AffectedModelLevel | AffectedProperty;
type ImpactEntry =
  | { readonly kind: 'group'; readonly level: AffectedLevel; readonly subsequent: boolean }
  | { readonly kind: 'item'; readonly item: AffectedItem };

interface ImpactLabels {
  readonly singular: string;
  readonly plural: string;
  readonly title: string;
}

type ImpactKind = 'nodes' | 'relations' | 'levels' | 'properties';
interface ImpactAction {
  readonly kind: ImpactKind;
  readonly count: number;
}
/** Body of a confirmation: message plus the affected levels, nodes, relations and properties. */
@Component({
  selector: 'nori-confirmation-content',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ScrollOverflowDirective,
    ScrollHintsComponent,
    TranslocoDirective,
    List,
    ListItemTemplate,
    Button,
    DialogHeader,
    LucideArrowRight,
    LucideX,
    LucideSearch,
    LucideBox,
    LucideSpline,
    LucideLayers,
    LucideList,
  ],
  templateUrl: './confirmation-content.component.html',
  styleUrl: './confirmation-content.component.scss',
})
export class ConfirmationContentComponent {
  protected readonly dialogs: DialogService = inject(DialogService);
  private readonly review: RemovalReviewService = inject(RemovalReviewService);

  public readonly message: InputSignal<ConfirmationMessage> = input.required<ConfirmationMessage>();
  public readonly details: InputSignal<readonly string[]> = input<readonly string[]>([]);
  public readonly affectedNodes: InputSignal<readonly AffectedNode[]> = input<readonly AffectedNode[]>([]);
  public readonly affectedRelations: InputSignal<readonly AffectedRelation[]> = input<readonly AffectedRelation[]>([]);
  public readonly affectedLevels: InputSignal<readonly AffectedModelLevel[]> = input<readonly AffectedModelLevel[]>([]);

  public readonly affectedProperties: InputSignal<readonly AffectedProperty[]> = input<readonly AffectedProperty[]>([]);

  private trigger: HTMLElement | null = null;
  protected readonly selection: WritableSignal<ImpactKind | null> = signal(null);

  private readonly messageKey: Signal<string> = computed((): string => {
    const message: ConfirmationMessage = this.message();

    return typeof message === 'string' ? '' : message.key;
  });
  private readonly messageTokens: Signal<Record<string, string>> = computed((): Record<string, string> => {
    const message: ConfirmationMessage = this.message();

    if (typeof message === 'string') return {};

    return Object.fromEntries(Object.keys(message.params).map((key: string): [string, string] => [key, `\uFFF0${key}\uFFF1`]));
  });
  private readonly translatedMessage: Signal<string> = translateSignal(this.messageKey, this.messageTokens);

  private readonly defaultImpactLabels: Readonly<Record<ImpactKind, ImpactLabels>> = {
    properties: {
      singular: 'editor.dataTypes.affectedProperty',
      plural: 'editor.dataTypes.affectedProperties',
      title: 'editor.dataTypes.changedProperties',
    },
    nodes: { singular: 'editor.affectedNodeRemoval', plural: 'editor.affectedNodesRemoval', title: 'editor.affectedNodesLabel' },
    relations: {
      singular: 'editor.affectedRelationRemoval',
      plural: 'editor.affectedRelationsRemoval',
      title: 'editor.affectedRelationsLabel',
    },
    levels: {
      singular: 'editor.affectedLevelRemoval',
      plural: 'editor.affectedLevelsRemoval',
      title: 'editor.affectedLevelsLabel',
    },
  };

  public readonly propertyLabels: InputSignal<ImpactLabels | null> = input<{
    singular: string;
    plural: string;
    title: string;
  } | null>(null);
  protected readonly impactLabels: Signal<Readonly<Record<ImpactKind, ImpactLabels>>> = computed(
    (): Readonly<Record<ImpactKind, ImpactLabels>> => ({
      ...this.defaultImpactLabels,
      properties: this.propertyLabels() ?? this.defaultImpactLabels.properties,
    }),
  );

  protected readonly impactActions: Signal<readonly ImpactAction[]> = computed((): readonly ImpactAction[] =>
    [
      { kind: 'properties' as const, count: this.affectedProperties().length },
      { kind: 'levels' as const, count: this.affectedLevels().length },
      { kind: 'nodes' as const, count: this.affectedNodes().length },
      { kind: 'relations' as const, count: this.affectedRelations().length },
    ].filter((action: ImpactAction): boolean => action.count > 0),
  );
  protected readonly entries: Signal<readonly ImpactEntry[]> = computed((): readonly ImpactEntry[] => {
    if (this.selection() === 'levels') {
      return [...this.affectedLevels()]
        .sort(
          (left: AffectedModelLevel, right: AffectedModelLevel): number =>
            (left.modelLevelIndex ?? Infinity) - (right.modelLevelIndex ?? Infinity),
        )
        .map((item: AffectedModelLevel): ImpactEntry => ({ kind: 'item', item }));
    }

    const items: readonly AffectedItem[] =
      this.selection() === 'properties'
        ? this.affectedProperties()
        : this.selection() === 'nodes'
          ? this.affectedNodes()
          : this.affectedRelations();
    const groups: Map<string, { level: AffectedLevel; items: AffectedItem[] }> = new Map();

    for (const item of items) {
      const key: string = JSON.stringify([item.modelLevelIndex, item.modelName]);
      const group: { level: AffectedLevel; items: AffectedItem[] } = groups.get(key) ?? { level: item, items: [] };

      group.items.push(item);
      groups.set(key, group);
    }

    return [...groups.values()]
      .sort(
        (a: { level: AffectedLevel; items: AffectedItem[] }, b: { level: AffectedLevel; items: AffectedItem[] }): number =>
          (a.level.modelLevelIndex ?? Infinity) - (b.level.modelLevelIndex ?? Infinity),
      )
      .flatMap((group: { level: AffectedLevel; items: AffectedItem[] }, index: number): ImpactEntry[] => [
        { kind: 'group', level: group.level, subsequent: index > 0 },
        ...group.items.map((item: AffectedItem): ImpactEntry => ({ kind: 'item', item })),
      ]);
  });
  protected readonly messageParts: Signal<readonly MessagePart[]> = computed((): readonly MessagePart[] => {
    const message: ConfirmationMessage = this.message();

    if (typeof message === 'string') return [{ text: message, emphasised: false }];

    return this.translatedMessage()
      .split(EMPHASISED_PARAMETER_PATTERN)
      .filter(Boolean)
      .map((part: string): MessagePart =>
        part.startsWith('\uFFF0') && part.endsWith('\uFFF1')
          ? { text: message.params[part.slice(1, -1)] ?? '', emphasised: true }
          : { text: part, emphasised: false },
      );
  });

  public constructor() {
    effect((): void => {
      if (!this.dialogs.isDetailsOpen()) {
        this.selection.set(null);
        this.trigger?.focus({ preventScroll: true });
        this.trigger = null;
      }
    });
  }

  protected async inspect(location: WorkspaceLocation): Promise<void> {
    await this.review.inspect(location);
  }

  protected impactName(item: AffectedItem): string {
    return 'name' in item ? item.name : item.modelName;
  }

  protected isAffectedProperty(item: AffectedItem): item is AffectedProperty {
    return 'replacementType' in item;
  }

  protected isAffectedLevel(item: AffectedItem): item is AffectedModelLevel {
    return 'nodeCount' in item;
  }

  protected isAffectedNode(item: AffectedItem): item is AffectedNode {
    return 'propertyCount' in item;
  }

  protected isAffectedRelation(item: AffectedItem): item is AffectedRelation {
    return 'from' in item;
  }

  protected impactLabel(action: ImpactAction): string {
    const labels: ImpactLabels = this.impactLabels()[action.kind];

    return action.count === 1 ? labels.singular : labels.plural;
  }

  protected closeDetails(): void {
    this.dialogs.isDetailsOpen.set(false);
  }

  protected showDetails(kind: ImpactKind, event: Event): void {
    if (this.selection() === kind) {
      this.closeDetails();

      return;
    }

    this.trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.selection.set(kind);
    this.dialogs.isDetailsOpen.set(true);
  }
}
