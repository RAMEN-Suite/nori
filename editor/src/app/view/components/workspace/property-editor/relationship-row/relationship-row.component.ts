import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChildren,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LucideTrash } from '@lucide/angular';
import { ModelRef, type Bounds, type Node, type Relation } from '@ramen-suite/core/model';
import { Button, Divider, Input, InputGroup, InputGroupAddon, JoinItem, Popover, PopoverTrigger } from '@sushi-kit/angular';
import { ProjectService } from '../../../../../services/projects/project.service';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';

type RelationEnd = 'from' | 'to';

@Component({
  selector: 'nori-relationship-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Button,
    Divider,
    Input,
    InputGroup,
    InputGroupAddon,
    JoinItem,
    Popover,
    PopoverTrigger,
    LucideTrash,
    TranslocoDirective,
    NgTemplateOutlet,
  ],
  templateUrl: './relationship-row.component.html',
  styleUrl: './relationship-row.component.scss',
  host: {
    '(focusin)': 'hasFocusWithin.set(true)',
    '(focusout)': 'handleFocusOut($event)',
  },
})
export class RelationshipRowComponent {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly cardinalityPopovers: Signal<readonly Popover[]> = viewChildren(Popover);
  public readonly relation: InputSignal<Relation> = input.required();
  public readonly isIncoming: InputSignal<boolean> = input.required();
  public readonly isSelfRelation: InputSignal<boolean> = input.required();
  public readonly isReadOnly: InputSignal<boolean> = input.required();
  public readonly isDisabled: InputSignal<boolean> = input.required();
  public readonly inspect: OutputEmitterRef<void> = output();
  public readonly remove: OutputEmitterRef<void> = output();
  public readonly hasOpenCardinality: Signal<boolean> = computed((): boolean =>
    this.cardinalityPopovers().some((popover: Popover): boolean => popover.open()),
  );
  protected readonly hasFocusWithin: WritableSignal<boolean> = signal(false);
  public readonly isFocusedOrOpen: Signal<boolean> = computed((): boolean => this.hasOpenCardinality() || this.hasFocusWithin());

  protected readonly ends: readonly RelationEnd[] = ['from', 'to'];
  protected readonly isSaving: WritableSignal<boolean> = signal(false);
  protected readonly isLocked: Signal<boolean> = computed(
    (): boolean => this.isReadOnly() || this.isDisabled() || this.isSaving(),
  );
  protected readonly presets: readonly { key: string; bounds: Bounds }[] = [
    { key: 'editor.propertyCardinality.list.label', bounds: { lowerBound: 0, upperBound: -1 } },
    { key: 'editor.propertyCardinality.optional.label', bounds: { lowerBound: 0, upperBound: 1 } },
    { key: 'editor.propertyCardinality.required.label', bounds: { lowerBound: 1, upperBound: 1 } },
    { key: 'editor.propertyCardinality.nonEmpty.label', bounds: { lowerBound: 1, upperBound: -1 } },
  ];

  protected nodeInfo(end: RelationEnd): { name: string; colour: string } {
    const reference: string = this.relation()[end].nodeId;
    const node: Node | undefined = this.workspace.queries.resolveNode(reference);
    const colourKey: string = ModelRef.localId(node?.superTypes[0] ?? node?.id ?? reference);
    return {
      name: node?.name ?? reference,
      colour: this.workspace.store.currentNodeColours()[colourKey] ?? 'var(--color-base-content)',
    };
  }

  protected rangeLabel({ lowerBound, upperBound }: Bounds): string {
    if (lowerBound === upperBound) return String(lowerBound);
    return String(lowerBound) + '…' + (upperBound === -1 ? '∞' : String(upperBound));
  }

  protected sameBounds(left: Bounds, right: Bounds): boolean {
    return left.lowerBound === right.lowerBound && left.upperBound === right.upperBound;
  }

  protected handleFocusOut(event: FocusEvent): void {
    const row: EventTarget | null = event.currentTarget;
    if (row instanceof HTMLElement && event.relatedTarget instanceof Element && row.contains(event.relatedTarget)) return;
    this.hasFocusWithin.set(false);
  }

  protected async selectPreset(end: RelationEnd, bounds: Bounds, editor: Popover): Promise<void> {
    if (await this.updateBounds(end, bounds)) editor.hide(true);
  }

  protected async saveCustom(end: RelationEnd, minimum: HTMLInputElement, maximum: HTMLInputElement): Promise<void> {
    if (this.isLocked()) return;

    const previous: Bounds = this.relation()[end].bounds;
    const lowerBound: number = this.readCount(minimum, 0, previous.lowerBound);
    const maximumValue: number = this.readCount(maximum, -1, previous.upperBound);
    const upperBound: number = maximumValue === -1 ? -1 : Math.max(lowerBound, maximumValue);
    const bounds: Bounds = { lowerBound, upperBound };
    const saved: boolean = await this.updateBounds(end, bounds);
    const displayed: Bounds = saved ? bounds : previous;
    minimum.value = String(displayed.lowerBound);
    maximum.value = displayed.upperBound === -1 ? '' : String(displayed.upperBound);
  }

  private readCount(input: HTMLInputElement, emptyValue: number, previous: number): number {
    if (input.validity.badInput) return previous;
    if (!input.value) return emptyValue;
    const value: number = input.valueAsNumber;
    return Number.isFinite(value) ? Math.max(0, Math.round(value)) : previous;
  }

  private async updateBounds(end: RelationEnd, bounds: Bounds): Promise<boolean> {
    if (this.isLocked()) return false;

    const relation: Relation = this.relation();
    const endpoint: Relation[RelationEnd] = relation[end];
    if (this.sameBounds(endpoint.bounds, bounds)) return true;

    this.isSaving.set(true);
    try {
      await this.workspace.actions.updateRelation(relation.id, { [end]: { ...endpoint, bounds } });
      return true;
    } catch (error: unknown) {
      this.projects.reportError(error);
      return false;
    } finally {
      this.isSaving.set(false);
    }
  }
}
