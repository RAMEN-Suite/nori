import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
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
import { FormsModule } from '@angular/forms';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideCheck } from '@lucide/angular';
import { ModelRef, type Bounds, type Node } from '@ramen-suite/core/model';
import type { AnnotationShape, AnnotationShapeRelation, RelationOption } from '@ramen-suite/core/ramen';
import { Button, Checkbox, InputNumber, Toggle } from '@sushi-kit/angular';

import { ScrollOverflowDirective } from '../../../../../../directives/scroll-overflow.directive';
import { FieldValidationError } from '../../../../../../models/field-validation-error';
import { WorkspaceService, type WorkspaceContext } from '../../../../../../services/workspace/workspace.service';
import { errorMessage } from '../../../../../../utils/error-message';
import { ScrollHintsComponent } from '../../../../shared/scroll-hints/scroll-hints.component';
import { describeAnnotationRule } from '../annotation-rule-summary';

@Component({
  selector: 'nori-shape-relation-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ScrollOverflowDirective,
    ScrollHintsComponent,
    FormsModule,
    TranslocoDirective,
    Button,
    Checkbox,
    Toggle,
    InputNumber,
    LucideCheck,
    NgTemplateOutlet,
  ],
  templateUrl: './shape-relation-form.component.html',
  styleUrl: './shape-relation-form.component.scss',
})
export class ShapeRelationFormComponent {
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  public readonly shape: InputSignal<AnnotationShape> = input.required();
  public readonly ownerModelId: InputSignal<string> = input.required();
  public readonly index: InputSignal<number> = input(-1);
  public readonly editable: InputSignal<boolean> = input(true);
  public readonly fixedDirection: InputSignal<'incoming' | 'outgoing' | null> = input<'incoming' | 'outgoing' | null>(null);
  public readonly section: InputSignal<'all' | 'targets' | 'count'> = input<'all' | 'targets' | 'count'>('all');
  public readonly targetsMode: InputSignal<'select' | 'chips'> = input<'select' | 'chips'>('select');
  public readonly autoSave: InputSignal<boolean> = input(false);
  public readonly saved: OutputEmitterRef<number> = output();
  public readonly submitRequested: OutputEmitterRef<void> = output();
  protected readonly error: WritableSignal<{ readonly field: string; readonly message: string } | null> = linkedSignal({
    source: (): (string | number)[] => [this.shape().id, this.index()],
    computation: (): null => null,
  });
  public readonly isSaving: WritableSignal<boolean> = signal(false);
  private readonly initialRelation: Signal<AnnotationShapeRelation> = computed((): AnnotationShapeRelation => {
    const rule: AnnotationShapeRelation | undefined = this.shape().relations[this.index()];
    const modelId: string = this.ownerModelId();

    return {
      relationIds:
        rule?.relationIds.map((ref: string): string => (ModelRef.isQualified(ref) ? ref : ModelRef.qualify(modelId, ref))) ?? [],
      direction:
        rule?.direction ??
        this.fixedDirection() ??
        (this.allOptions().some((option: RelationOption): boolean => option.direction === 'incoming') ? 'incoming' : 'outgoing'),
      bounds: { lowerBound: rule?.bounds.lowerBound ?? 0, upperBound: rule?.bounds.upperBound ?? -1 },
    };
  });
  protected readonly direction: WritableSignal<'incoming' | 'outgoing'> = linkedSignal({
    source: this.initialRelation,
    computation: (relation: NoInfer<AnnotationShapeRelation>): 'incoming' | 'outgoing' => relation.direction,
  });
  protected readonly refs: WritableSignal<readonly string[]> = linkedSignal({
    source: this.initialRelation,
    computation: (relation: NoInfer<AnnotationShapeRelation>): readonly string[] => relation.relationIds,
  });
  protected readonly minimum: WritableSignal<number> = linkedSignal({
    source: this.initialRelation,
    computation: (relation: NoInfer<AnnotationShapeRelation>): number => relation.bounds.lowerBound,
  });
  protected readonly maximum: WritableSignal<number | null> = linkedSignal({
    source: this.initialRelation,
    computation: (relation: NoInfer<AnnotationShapeRelation>): number | null => this.upperLimit(relation),
  });
  private readonly initialValue: WritableSignal<string> = linkedSignal((): string => JSON.stringify(this.initialRelation()));

  private readonly allOptions: Signal<readonly RelationOption[]> = computed((): readonly RelationOption[] => {
    this.workspace.store.currentModel();
    const nodeId: string | null = this.workspace.store.currentNodeId();

    return nodeId ? (this.workspace.store.getDraft().suggestAnnotationShapeOptions(nodeId)?.relations ?? []) : [];
  });
  protected readonly options: Signal<readonly RelationOption[]> = computed((): RelationOption[] =>
    this.allOptions().filter((option: RelationOption): boolean => option.direction === this.direction()),
  );
  protected readonly directions: readonly ('incoming' | 'outgoing')[] = ['incoming', 'outgoing'];
  protected readonly advancedOpen: WritableSignal<boolean> = linkedSignal({
    source: (): boolean => {
      const bounds: Bounds = this.initialRelation().bounds;

      return ![0, 1].includes(bounds.lowerBound) || ![1, -1].includes(bounds.upperBound);
    },
    computation: (custom: boolean, previous: { source: boolean; value: boolean } | undefined): boolean =>
      custom || (previous?.value ?? false),
  });

  public readonly preview: Signal<ReturnType<typeof describeAnnotationRule> | null> = computed(
    (): { key: string; params: { min: number; max: number; targets: string } } | null =>
      this.refs().length
        ? describeAnnotationRule(
            this.direction(),
            this.values().bounds,
            this.options()
              .filter((option: RelationOption): boolean => this.refs().includes(this.reference(option)))
              .map((option: RelationOption): string => option.targetName),
          )
        : null,
  );

  protected async setRequired(required: boolean): Promise<void> {
    await this.setCount(required ? 1 : 0, this.maximum() === 0 && required ? 1 : this.maximum());
  }

  protected async setMultiple(multiple: boolean): Promise<void> {
    await this.setCount(multiple ? this.minimum() : Math.min(this.minimum(), 1), multiple ? null : 1);
  }

  protected modeLabel(direction: 'incoming' | 'outgoing'): string {
    const expected: string = direction === 'incoming' ? 'HAS_ANNOTATION' : 'REFERS_TO';

    return this.allOptions()
      .filter((option: RelationOption): boolean => option.direction === direction)
      .every((option: RelationOption): boolean => option.name === expected)
      ? 'editor.shapes.simpleRules.' + (direction === 'incoming' ? 'annotates' : 'refersTo')
      : 'editor.shapes.' + direction;
  }

  protected targetColour(option: RelationOption): string {
    const reference: string = ModelRef.isQualified(option.targetNodeId)
      ? option.targetNodeId
      : ModelRef.qualify(option.modelId, option.targetNodeId);
    const node: Node | undefined = this.workspace.queries.resolveNode(reference);
    const key: string = ModelRef.localId(node?.superTypes[0] ?? node?.id ?? reference);

    return this.workspace.store.currentNodeColours()[key] ?? 'var(--color-base-content)';
  }

  protected async setCount(minimum: number, maximum: number | null): Promise<void> {
    this.error.set(null);
    this.minimum.set(minimum);
    this.maximum.set(maximum === null ? null : Math.max(minimum, maximum));

    if (this.autoSave()) await this.commit();
  }

  public reset(): void {
    const relation: AnnotationShapeRelation = this.initialRelation();

    this.direction.set(relation.direction);
    this.refs.set(relation.relationIds);
    this.minimum.set(relation.bounds.lowerBound);
    this.maximum.set(this.upperLimit(relation));
    this.initialValue.set(JSON.stringify(relation));
  }

  private upperLimit(relation: AnnotationShapeRelation): number | null {
    return relation.bounds.upperBound === -1 ? null : relation.bounds.upperBound;
  }

  public hasChanges(): boolean {
    return this.initialValue() !== JSON.stringify(this.values());
  }

  public canSubmit(): boolean {
    return this.refs().length > 0 && this.hasChanges();
  }

  protected changeDirection(value: unknown): void {
    if (this.fixedDirection() || (value !== 'outgoing' && value !== 'incoming')) return;

    this.error.set(null);
    this.direction.set(value);
    this.refs.set([]);
  }

  protected reference(option: RelationOption): string {
    return ModelRef.isQualified(option.ref) ? option.ref : ModelRef.qualify(option.modelId, option.ref);
  }

  protected async toggle(option: RelationOption): Promise<void> {
    if (!this.editable() || this.isSaving()) return;

    this.error.set(null);
    const ref: string = this.reference(option);
    const previous: readonly string[] = this.refs();

    if (this.isLastSavedTarget(ref)) {
      this.error.set({ field: 'relations', message: 'editor.shapes.simpleRules.keepTarget' });

      return;
    }

    this.initialiseBounds(option);
    this.refs.update((refs: readonly string[]): readonly string[] =>
      refs.includes(ref) ? refs.filter((item: string): boolean => item !== ref) : [...refs, ref],
    );

    if (this.autoSave()) {
      if (!this.refs().length) this.error.set({ field: 'relations', message: 'editor.shapes.simpleRules.chooseTarget' });
      else if (!(await this.commit()) && this.targetsMode() === 'chips') this.refs.set(previous);
    }
  }

  private isLastSavedTarget(reference: string): boolean {
    return this.index() >= 0 && this.targetsMode() === 'chips' && this.refs().length === 1 && this.refs().includes(reference);
  }

  private initialiseBounds(option: RelationOption): void {
    if (this.index() >= 0 || this.refs().length) return;

    const oneItem: Bounds | undefined =
      this.direction() === 'incoming'
        ? option.cardinalityOptions.find((bounds: Bounds): boolean => bounds.lowerBound === 1 && bounds.upperBound === 1)
        : undefined;
    const bounds: Bounds = oneItem ?? option.suggestedBounds;

    this.minimum.set(bounds.lowerBound);
    this.maximum.set(bounds.upperBound === -1 ? null : bounds.upperBound);
  }

  public async commit(): Promise<boolean> {
    if (!this.editable() || this.isSaving() || !this.canSubmit()) return false;

    this.error.set(null);
    this.isSaving.set(true);

    try {
      const shape: AnnotationShape = this.shape();
      const relations: AnnotationShapeRelation[] = [...shape.relations];
      const index: number = this.index() < 0 ? relations.length : this.index();
      const submitted: AnnotationShapeRelation = this.values();

      relations[index] = submitted;
      const context: WorkspaceContext | null = this.workspace.context();

      await this.workspace.actions.updateAnnotationShape(shape.id, { relations });

      if (this.destroyRef.destroyed || !context || !this.workspace.isCurrent(context) || this.shape().id !== shape.id)
        return false;

      this.initialValue.set(JSON.stringify(submitted));
      this.saved.emit(index);

      return true;
    } catch (error: unknown) {
      this.showError(error);

      return false;
    } finally {
      this.isSaving.set(false);
    }
  }

  private showError(error: unknown): void {
    if (this.destroyRef.destroyed) return;

    if (error instanceof FieldValidationError) this.error.set({ field: error.field, message: error.message });
    else this.error.set({ field: 'form', message: errorMessage(error, this.translations) });
  }

  private values(): AnnotationShapeRelation {
    return {
      relationIds: this.refs(),
      direction: this.direction(),
      bounds: { lowerBound: this.minimum(), upperBound: this.maximum() ?? -1 },
    };
  }
}
