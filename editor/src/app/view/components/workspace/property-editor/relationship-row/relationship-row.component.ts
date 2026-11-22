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
import { Button, Divider, InputNumber, Popover, PopoverTrigger } from '@sushi-kit/angular';
import { ProjectService } from '../../../../../services/projects/project.service';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';

type RelationEnd = 'from' | 'to';

@Component({
  selector: 'nori-relationship-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Divider, InputNumber, Popover, PopoverTrigger, LucideTrash, TranslocoDirective, NgTemplateOutlet],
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
  private pendingBounds: Promise<boolean> = Promise.resolve(true);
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

  protected async saveCustom(end: RelationEnd, minimum: InputNumber, maximum: InputNumber): Promise<void> {
    if (this.isReadOnly() || this.isDisabled()) return;

    const previous: Bounds = this.relation()[end].bounds;
    const minimumValue: number | null = minimum.value();
    const maximumValue: number | null = maximum.value();
    const lowerBound: number = this.readCount(minimumValue, 0, previous.lowerBound);
    const upperValue: number = this.readCount(maximumValue, -1, previous.upperBound);
    const upperBound: number = upperValue === -1 ? -1 : Math.max(lowerBound, upperValue);
    const bounds: Bounds = { lowerBound, upperBound };
    const saved: boolean = await this.updateBounds(end, bounds);
    if (minimum.value() !== minimumValue || maximum.value() !== maximumValue) return;
    const displayed: Bounds = saved ? bounds : this.relation()[end].bounds;
    minimum.value.set(displayed.lowerBound);
    maximum.value.set(displayed.upperBound === -1 ? null : displayed.upperBound);
  }

  private readCount(value: number | null, emptyValue: number, previous: number): number {
    if (value === null) return emptyValue;
    return Number.isFinite(value) ? Math.max(0, Math.round(value)) : previous;
  }

  private updateBounds(end: RelationEnd, bounds: Bounds): Promise<boolean> {
    const context: ReturnType<WorkspaceService['context']> = this.workspace.context();
    const id: string = this.relation().id;
    const save: Promise<boolean> = this.pendingBounds.then((): Promise<boolean> => {
      if (!context || !this.workspace.isCurrent(context) || this.relation().id !== id) return Promise.resolve(false);
      return this.persistBounds(end, bounds);
    });
    this.pendingBounds = save.catch((): boolean => false);
    return save;
  }

  private async persistBounds(end: RelationEnd, bounds: Bounds): Promise<boolean> {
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
