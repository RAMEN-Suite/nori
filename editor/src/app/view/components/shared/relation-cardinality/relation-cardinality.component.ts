import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  signal,
  viewChild,
  type InputSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { FocusMonitor, InputModalityDetector } from '@angular/cdk/a11y';
import { type Bounds, type Relation } from '@ramen-suite/core/model';
import { Button, Divider, InputNumber, Popover, PopoverTrigger } from '@sushi-kit/angular';
import { ProjectService } from '../../../../services/projects/project.service';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';

type RelationEnd = 'from' | 'to';

@Component({
  selector: 'nori-relation-cardinality',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Divider, InputNumber, Popover, PopoverTrigger, TranslocoDirective],
  templateUrl: './relation-cardinality.component.html',
  styleUrl: './relation-cardinality.component.scss',
  host: { class: 'inline-flex shrink-0' },
})
export class RelationCardinalityComponent {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly focusMonitor: FocusMonitor = inject(FocusMonitor);
  private readonly modality: InputModalityDetector = inject(InputModalityDetector);
  protected readonly pointerRestoredFocus: WritableSignal<boolean> = signal(false);
  private readonly editor: Signal<Popover | undefined> = viewChild(Popover);
  private readonly trigger: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild('trigger');
  public readonly relation: InputSignal<Relation> = input.required();
  public readonly end: InputSignal<RelationEnd> = input.required();
  public readonly isReadOnly: InputSignal<boolean> = input.required();
  public readonly isDisabled: InputSignal<boolean> = input(false);
  public readonly hasOpenCardinality: Signal<boolean> = computed((): boolean => this.editor()?.open() ?? false);
  public readonly isSaving: WritableSignal<boolean> = signal(false);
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

  protected rangeLabel({ lowerBound, upperBound }: Bounds): string {
    if (lowerBound === upperBound) return String(lowerBound);
    return String(lowerBound) + '…' + (upperBound === -1 ? '∞' : String(upperBound));
  }

  protected sameBounds(left: Bounds, right: Bounds): boolean {
    return left.lowerBound === right.lowerBound && left.upperBound === right.upperBound;
  }

  protected restoreTriggerFocus(open: boolean): void {
    const trigger: HTMLButtonElement | undefined = this.trigger()?.nativeElement;
    if (open || !trigger) return;
    // The popover backdrop intercepts the closing click, so the button does not receive focus itself.
    const keyboard: boolean = this.modality.mostRecentModality === 'keyboard';
    this.pointerRestoredFocus.set(!keyboard);
    this.focusMonitor.focusVia(trigger, keyboard ? 'keyboard' : 'mouse', { preventScroll: true });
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
