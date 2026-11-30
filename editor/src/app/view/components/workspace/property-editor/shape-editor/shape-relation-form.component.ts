import { FieldValidationError } from '../../../../../models/FieldValidationError';
import {
  DestroyRef,
  ChangeDetectionStrategy,
  Component,
  computed,
  linkedSignal,
  inject,
  input,
  output,
  signal,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective } from '@jsverse/transloco';
import { ModelRef, type Node } from '@ramen-suite/core/model';
import type { AnnotationShape, AnnotationShapeRelation, RelationOption } from '@ramen-suite/core/ramen';
import { Button, Checkbox, InputNumber } from '@sushi-kit/angular';
import { WorkspaceService, type WorkspaceContext } from '../../../../../services/workspace/workspace.service';

@Component({
  selector: 'nori-shape-relation-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslocoDirective, Button, Checkbox, InputNumber],
  templateUrl: './shape-relation-form.component.html',
  styleUrl: './shape-relation-form.component.scss',
})
export class ShapeRelationFormComponent {
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  public readonly shape: InputSignal<AnnotationShape> = input.required();
  public readonly ownerModelId: InputSignal<string> = input.required();
  public readonly index: InputSignal<number> = input(-1);
  public readonly editable: InputSignal<boolean> = input(true);
  public readonly section: InputSignal<'all' | 'targets' | 'count'> = input<'all' | 'targets' | 'count'>('all');
  public readonly autoSave: InputSignal<boolean> = input(false);
  public readonly saved: OutputEmitterRef<number> = output();
  public readonly submitRequested: OutputEmitterRef<void> = output();
  protected readonly error: WritableSignal<{ readonly field: string; readonly message: string } | null> = linkedSignal({
    source: () => [this.shape().id, this.index()],
    computation: () => null,
  });
  public readonly isSaving: WritableSignal<boolean> = signal(false);
  private readonly initialRelation: Signal<AnnotationShapeRelation> = computed((): AnnotationShapeRelation => {
    const rule: AnnotationShapeRelation | undefined = this.shape().relations[this.index()];
    const modelId: string = this.ownerModelId();
    return {
      relationIds:
        rule?.relationIds.map((ref: string): string => (ModelRef.isQualified(ref) ? ref : ModelRef.qualify(modelId, ref))) ?? [],
      direction:
        rule?.direction ?? (this.allOptions().some((option) => option.direction === 'incoming') ? 'incoming' : 'outgoing'),
      bounds: { lowerBound: rule?.bounds.lowerBound ?? 0, upperBound: rule?.bounds.upperBound ?? -1 },
    };
  });
  protected readonly direction: WritableSignal<'incoming' | 'outgoing'> = linkedSignal({
    source: this.initialRelation,
    computation: (relation): 'incoming' | 'outgoing' => relation.direction,
  });
  protected readonly refs: WritableSignal<readonly string[]> = linkedSignal({
    source: this.initialRelation,
    computation: (relation): readonly string[] => relation.relationIds,
  });
  protected readonly minimum: WritableSignal<number> = linkedSignal({
    source: this.initialRelation,
    computation: (relation): number => relation.bounds.lowerBound,
  });
  protected readonly maximum: WritableSignal<number | null> = linkedSignal({
    source: this.initialRelation,
    computation: (relation): number | null => this.upperLimit(relation),
  });
  private readonly initialValue: WritableSignal<string> = linkedSignal((): string => JSON.stringify(this.initialRelation()));

  private readonly allOptions: Signal<readonly RelationOption[]> = computed(() => {
    this.workspace.store.currentModel();
    const nodeId: string | null = this.workspace.store.currentNodeId();
    return nodeId ? (this.workspace.store.getDraft().suggestAnnotationShapeOptions(nodeId)?.relations ?? []) : [];
  });
  protected readonly options: Signal<readonly RelationOption[]> = computed(() =>
    this.allOptions().filter((option) => option.direction === this.direction()),
  );
  protected readonly directions: readonly ('incoming' | 'outgoing')[] = ['incoming', 'outgoing'];
  protected readonly presets: readonly { label: string; minimum: number; maximum: number | null }[] = [
    { label: 'any', minimum: 0, maximum: null },
    { label: 'optional', minimum: 0, maximum: 1 },
    { label: 'one', minimum: 1, maximum: 1 },
    { label: 'atLeastOne', minimum: 1, maximum: null },
  ];

  protected modeLabel(direction: 'incoming' | 'outgoing'): string {
    const expected: string = direction === 'incoming' ? 'HAS_ANNOTATION' : 'REFERS_TO';
    return this.allOptions()
      .filter((option) => option.direction === direction)
      .every((option) => option.name === expected)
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
    if (value !== 'outgoing' && value !== 'incoming') return;
    this.error.set(null);
    this.direction.set(value);
    this.refs.set([]);
  }

  protected reference(option: RelationOption): string {
    return ModelRef.isQualified(option.ref) ? option.ref : ModelRef.qualify(option.modelId, option.ref);
  }

  protected async toggle(option: RelationOption): Promise<void> {
    this.error.set(null);
    const ref: string = this.reference(option);
    if (this.index() < 0 && !this.refs().length) {
      this.minimum.set(option.suggestedBounds.lowerBound);
      this.maximum.set(option.suggestedBounds.upperBound === -1 ? null : option.suggestedBounds.upperBound);
    }
    this.refs.update((refs: readonly string[]): readonly string[] =>
      refs.includes(ref) ? refs.filter((item: string): boolean => item !== ref) : [...refs, ref],
    );
    if (this.autoSave()) {
      if (!this.refs().length) this.error.set({ field: 'relations', message: 'editor.shapes.simpleRules.chooseTarget' });
      else await this.commit();
    }
  }

  public async commit(): Promise<void> {
    if (!this.editable() || this.isSaving() || !this.canSubmit()) return;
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
      if (this.destroyRef.destroyed || !context || !this.workspace.isCurrent(context) || this.shape().id !== shape.id) return;
      this.initialValue.set(JSON.stringify(submitted));
      this.saved.emit(index);
    } catch (error: unknown) {
      this.showError(error);
    } finally {
      this.isSaving.set(false);
    }
  }

  private showError(error: unknown): void {
    if (this.destroyRef.destroyed) return;
    if (error instanceof FieldValidationError) this.error.set({ field: error.field, message: error.message });
    else this.error.set({ field: 'form', message: error instanceof Error ? error.message : String(error) });
  }

  private values(): AnnotationShapeRelation {
    return {
      relationIds: this.refs(),
      direction: this.direction(),
      bounds: { lowerBound: this.minimum(), upperBound: this.maximum() ?? -1 },
    };
  }
}
