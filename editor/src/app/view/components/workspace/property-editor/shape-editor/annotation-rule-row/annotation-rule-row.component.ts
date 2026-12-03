import { FocusMonitor, InputModalityDetector } from '@angular/cdk/a11y';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
  viewChildren,
  type EffectCleanupRegisterFn,
  type ElementRef,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
  type WritableSignal,
} from '@angular/core';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideGitBranch, LucidePencil, LucideTrash } from '@lucide/angular';
import { ModelRef, type Bounds, type Node, type Relation } from '@ramen-suite/core/model';
import type { AnnotationShape, AnnotationShapeRelation } from '@ramen-suite/core/ramen';
import { Button, Popover } from '@sushi-kit/angular';

import { IconTooltipDirective, TooltipDirective } from '../../../../../../directives/tooltip.directive';
import { WorkspaceService } from '../../../../../../services/workspace/workspace.service';
import { errorMessage } from '../../../../../../utils/error-message';
import {
  CardinalityOptionsComponent,
  equalCardinality,
  formatCardinality,
} from '../../../../shared/cardinality-options/cardinality-options.component';
import { describeAnnotationRule } from '../annotation-rule-summary';
import { ShapeRelationFormComponent } from '../shape-relation-form/shape-relation-form.component';

interface RuleTarget {
  readonly reference: string;
  readonly name: string;
  readonly colour: string;
}
interface RuleGroup {
  readonly name: string;
  readonly label: string;
  readonly nodes: RuleTarget[];
}

/** One annotation rule in the shape editor, with its summary, targets and inline editing. */
@Component({
  selector: 'nori-annotation-rule-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoDirective,
    LucideTrash,
    LucidePencil,
    LucideGitBranch,
    Button,
    Popover,
    CardinalityOptionsComponent,
    ShapeRelationFormComponent,
    IconTooltipDirective,
    TooltipDirective,
  ],
  templateUrl: './annotation-rule-row.component.html',
  styleUrl: './annotation-rule-row.component.scss',
})
export class AnnotationRuleRowComponent {
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  protected readonly countSaving: WritableSignal<boolean> = signal(false);
  protected readonly countError: WritableSignal<string | null> = linkedSignal({
    source: (): string => `${this.shape().id}:${this.index()}`,
    computation: (): null => null,
  });
  private pendingBounds: Promise<boolean> = Promise.resolve(true);
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  public readonly relations: InputSignal<readonly Relation[]> = input.required<readonly Relation[]>();
  public readonly direction: InputSignal<'incoming' | 'outgoing'> = input.required<'incoming' | 'outgoing'>();
  public readonly bounds: InputSignal<AnnotationShapeRelation['bounds']> = input.required<AnnotationShapeRelation['bounds']>();
  public readonly showRelationLabel: InputSignal<boolean> = input(true);
  public readonly editable: InputSignal<boolean> = input(false);
  public readonly shape: InputSignal<AnnotationShape> = input.required();
  public readonly ownerModelId: InputSignal<string> = input.required();
  public readonly index: InputSignal<number> = input.required();
  protected readonly targetEditor: Signal<Popover | undefined> = viewChild('targetPopover');
  protected readonly countEditor: Signal<Popover | undefined> = viewChild('countPopover');
  private readonly addTrigger: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild('addTrigger');
  private readonly countTrigger: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild('countTrigger');
  private readonly forms: Signal<readonly ShapeRelationFormComponent[]> = viewChildren(ShapeRelationFormComponent);
  private readonly focusMonitor: FocusMonitor = inject(FocusMonitor);
  private readonly modality: InputModalityDetector = inject(InputModalityDetector);
  protected readonly pointerRestoredFocus: WritableSignal<boolean> = signal(false);
  public readonly isOpen: Signal<boolean> = computed(
    (): boolean => !!this.targetEditor()?.open() || !!this.countEditor()?.open(),
  );
  public readonly isSaving: Signal<boolean> = computed(
    (): boolean => this.countSaving() || this.forms().some((form: ShapeRelationFormComponent): boolean => form.isSaving()),
  );
  protected readonly summary: Signal<ReturnType<typeof describeAnnotationRule>> = computed(
    (): { key: string; params: { min: number; max: number; targets: string } } =>
      describeAnnotationRule(
        this.direction(),
        this.bounds(),
        this.groups().flatMap((group: RuleGroup): string[] => group.nodes.map((node: RuleTarget): string => node.name)),
      ),
  );

  protected readonly cardinality: Signal<string> = computed((): string => formatCardinality(this.bounds()));

  private readonly targets: Signal<ElementRef<HTMLElement> | undefined> = viewChild('targets');
  protected readonly isMultiline: WritableSignal<boolean> = signal(false);
  public readonly remove: OutputEmitterRef<void> = output();
  public readonly inspect: OutputEmitterRef<string> = output();

  protected readonly groups: Signal<readonly RuleGroup[]> = computed((): RuleGroup[] => {
    const groups: Map<string, RuleGroup> = new Map();

    for (const relation of this.relations()) {
      const name: string = relation.name;
      const label: string =
        this.direction() === 'incoming' && name === 'HAS_ANNOTATION'
          ? 'editor.shapes.simpleRules.annotates'
          : this.direction() === 'outgoing' && name === 'REFERS_TO'
            ? 'editor.shapes.simpleRules.refersTo'
            : '';
      const group: RuleGroup = groups.get(name) ?? { name, label, nodes: [] };
      const reference: string = this.direction() === 'incoming' ? relation.from.nodeId : relation.to.nodeId;

      if (!group.nodes.some((node: RuleTarget): boolean => node.reference === reference))
        group.nodes.push({ reference, ...this.nodeInfo(reference) });

      groups.set(name, group);
    }

    return [...groups.values()];
  });
  protected readonly saveBounds: (bounds: Bounds) => Promise<boolean> = (bounds: Bounds): Promise<boolean> => {
    const context: ReturnType<WorkspaceService['context']> = this.workspace.context();
    const id: string = this.shape().id;
    const index: number = this.index();
    const save: Promise<boolean> = this.pendingBounds.then((): false | Promise<boolean> => {
      if (!context || !this.workspace.isCurrent(context) || this.shape().id !== id || this.index() !== index) return false;

      return this.persistBounds(bounds);
    });

    this.pendingBounds = save.catch((): boolean => false);

    return save;
  };

  public constructor() {
    afterRenderEffect({
      read: (onCleanup: EffectCleanupRegisterFn): void => {
        const targets: HTMLElement | undefined = this.targets()?.nativeElement;

        this.groups();

        if (!targets) return;

        const measure: () => void = (): void => {
          const chip: HTMLElement | null = targets.querySelector('.node-chip');

          this.isMultiline.set(!!chip && targets.getBoundingClientRect().height > chip.getBoundingClientRect().height + 1);
        };

        measure();
        const observer: ResizeObserver = new ResizeObserver(measure);

        observer.observe(targets);
        onCleanup((): void => observer.disconnect());
      },
    });
  }

  public focusTargets(): void {
    const trigger: HTMLButtonElement | undefined = this.addTrigger()?.nativeElement;

    if (trigger) this.focusMonitor.focusVia(trigger, this.modality.mostRecentModality === 'keyboard' ? 'keyboard' : 'mouse');
  }

  protected targetPopoverChanged(open: boolean): void {
    this.popoverChanged(open, this.addTrigger()?.nativeElement, this.countEditor());
  }

  protected countPopoverChanged(open: boolean): void {
    this.popoverChanged(open, this.countTrigger()?.nativeElement, this.targetEditor());
  }

  private popoverChanged(open: boolean, trigger: HTMLButtonElement | undefined, other: Popover | undefined): void {
    if (open) {
      other?.hide(false);

      return;
    }

    if (!trigger || other?.open()) return;

    const keyboard: boolean = this.modality.mostRecentModality === 'keyboard';

    this.pointerRestoredFocus.set(!keyboard);
    this.focusMonitor.focusVia(trigger, keyboard ? 'keyboard' : 'mouse', { preventScroll: true });
  }

  private async persistBounds(bounds: Bounds): Promise<boolean> {
    if (!this.editable() || this.isSaving()) return false;

    const shape: AnnotationShape = this.shape();
    const index: number = this.index();
    const rule: AnnotationShapeRelation | undefined = shape.relations[index];

    if (!rule) return false;

    if (equalCardinality(rule.bounds, bounds)) return true;

    this.countError.set(null);
    this.countSaving.set(true);

    try {
      await this.workspace.actions.updateAnnotationShape(shape.id, {
        relations: shape.relations.map((entry: AnnotationShapeRelation, i: number): AnnotationShapeRelation =>
          i === index ? { ...entry, bounds } : entry,
        ),
      });

      return true;
    } catch (error: unknown) {
      if (!this.destroyRef.destroyed) this.countError.set(errorMessage(error, this.translations));

      return false;
    } finally {
      this.countSaving.set(false);
    }
  }

  protected requestRemoval(): void {
    if (this.isSaving()) return;

    this.targetEditor()?.hide(false);
    this.countEditor()?.hide(false);
    this.remove.emit();
  }

  protected nodeInfo(reference: string): { name: string; colour: string } {
    const node: Node | undefined = this.workspace.queries.resolveNode(reference);
    const colourKey: string = ModelRef.localId(node?.superTypes[0] ?? node?.id ?? reference);

    return {
      name: this.workspace.queries.resolveNodeLabel(reference),
      colour: this.workspace.store.currentNodeColours()[colourKey] ?? 'var(--color-base-content)',
    };
  }
}
