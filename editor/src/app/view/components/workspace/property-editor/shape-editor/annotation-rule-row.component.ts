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
  type Signal,
  type OutputEmitterRef,
  type WritableSignal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LucideTrash } from '@lucide/angular';
import { FocusMonitor, InputModalityDetector } from '@angular/cdk/a11y';
import { ShapeRelationFormComponent } from './shape-relation-form.component';
import { Button, Popover, PopoverTrigger } from '@sushi-kit/angular';
import { ModelRef, type Node, type Relation } from '@ramen-suite/core/model';
import type { AnnotationShape, AnnotationShapeRelation } from '@ramen-suite/core/ramen';
import { IconTooltipDirective } from '../../../../../directives/tooltip.directive';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';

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

@Component({
  selector: 'nori-annotation-rule-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoDirective, LucideTrash, Button, IconTooltipDirective, Popover, PopoverTrigger, ShapeRelationFormComponent],
  templateUrl: './annotation-rule-row.component.html',
  styleUrl: './annotation-rule-row.component.scss',
})
export class AnnotationRuleRowComponent {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  public readonly relations: InputSignal<readonly Relation[]> = input.required<readonly Relation[]>();
  public readonly direction: InputSignal<'incoming' | 'outgoing'> = input.required<'incoming' | 'outgoing'>();
  public readonly bounds: InputSignal<AnnotationShapeRelation['bounds']> = input.required<AnnotationShapeRelation['bounds']>();
  public readonly editable: InputSignal<boolean> = input(false);
  public readonly shape: InputSignal<AnnotationShape> = input.required();
  public readonly ownerModelId: InputSignal<string> = input.required();
  public readonly index: InputSignal<number> = input.required();
  private readonly popovers: Signal<readonly Popover[]> = viewChildren(Popover);
  public readonly isOpen: Signal<boolean> = computed(() => this.popovers().some((popover) => popover.open()));
  private readonly editors: Signal<readonly ShapeRelationFormComponent[]> = viewChildren(ShapeRelationFormComponent);
  public readonly isSaving: Signal<boolean> = computed(() => this.editors().some((editor) => editor.isSaving()));
  private readonly focusMonitor: FocusMonitor = inject(FocusMonitor);
  private readonly modality: InputModalityDetector = inject(InputModalityDetector);
  protected readonly pointerRestoredFocus: WritableSignal<boolean> = signal(false);

  protected restoreFocus(open: boolean, trigger: HTMLButtonElement): void {
    if (open) return;
    const keyboard: boolean = this.modality.mostRecentModality === 'keyboard';
    this.pointerRestoredFocus.set(!keyboard);
    this.focusMonitor.focusVia(trigger, keyboard ? 'keyboard' : 'mouse', { preventScroll: true });
  }
  public readonly remove: OutputEmitterRef<void> = output();

  protected readonly groups: Signal<readonly RuleGroup[]> = computed(() => {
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
      if (!group.nodes.some((node) => node.reference === reference)) group.nodes.push({ reference, ...this.nodeInfo(reference) });
      groups.set(name, group);
    }
    return [...groups.values()];
  });

  protected nodeInfo(reference: string): { name: string; colour: string } {
    const node: Node | undefined = this.workspace.queries.resolveNode(reference);
    const colourKey: string = ModelRef.localId(node?.superTypes[0] ?? node?.id ?? reference);
    return {
      name: this.workspace.queries.resolveNodeLabel(reference),
      colour: this.workspace.store.currentNodeColours()[colourKey] ?? 'var(--color-base-content)',
    };
  }
}
