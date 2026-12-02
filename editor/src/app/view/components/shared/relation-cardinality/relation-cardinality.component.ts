import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
  type InputSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FocusMonitor, InputModalityDetector } from '@angular/cdk/a11y';

import { TranslocoDirective } from '@jsverse/transloco';
import { type Bounds, type Relation } from '@ramen-suite/core/model';
import { Button, Popover, PopoverTrigger } from '@sushi-kit/angular';

import {
  CardinalityOptionsComponent,
  formatCardinality,
  equalCardinality,
} from '../cardinality-options/cardinality-options.component';
import { FieldValidationError } from '../../../../models/field-validation-error';
import { ProjectService } from '../../../../services/projects/project.service';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';

type RelationEnd = 'from' | 'to';

@Component({
  selector: 'nori-relation-cardinality',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Popover, PopoverTrigger, TranslocoDirective, CardinalityOptionsComponent],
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
  protected readonly error: WritableSignal<string | null> = linkedSignal({
    source: (): string => `${this.relation().id}:${this.end()}`,
    computation: (): null => null,
  });
  private pendingBounds: Promise<boolean> = Promise.resolve(true);
  protected readonly isLocked: Signal<boolean> = computed(
    (): boolean => this.isReadOnly() || this.isDisabled() || this.isSaving(),
  );
  protected readonly rangeLabel: (bounds: Bounds) => string = formatCardinality;
  protected readonly sameBounds: (left: Bounds, right: Bounds) => boolean = equalCardinality;
  protected readonly saveBounds: (bounds: Bounds) => Promise<boolean> = (bounds: Bounds): Promise<boolean> =>
    this.updateBounds(this.end(), bounds);

  protected restoreTriggerFocus(open: boolean): void {
    const trigger: HTMLButtonElement | undefined = this.trigger()?.nativeElement;

    if (open || !trigger) return;

    // The popover backdrop intercepts the closing click, so the button does not receive focus itself.
    const keyboard: boolean = this.modality.mostRecentModality === 'keyboard';

    this.pointerRestoredFocus.set(!keyboard);
    this.focusMonitor.focusVia(trigger, keyboard ? 'keyboard' : 'mouse', { preventScroll: true });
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

    this.error.set(null);
    this.isSaving.set(true);

    try {
      await this.workspace.actions.updateRelation(relation.id, { [end]: { ...endpoint, bounds } });

      return true;
    } catch (error: unknown) {
      if (error instanceof FieldValidationError) this.error.set(error.message);
      else this.projects.reportError(error);

      return false;
    } finally {
      this.isSaving.set(false);
    }
  }
}
