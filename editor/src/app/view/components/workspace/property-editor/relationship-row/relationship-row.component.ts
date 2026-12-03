import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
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
import { ModelRef, type Node, type Relation } from '@ramen-suite/core/model';
import { Button } from '@sushi-kit/angular';

import { ValidationBrowserService } from '../../../../../services/workspace/workflows/validation-browser.service';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { type FindingTarget, type ValidationFinding } from '../../../../../utils/validation-findings';
import { RelationCardinalityComponent } from '../../../shared/relation-cardinality/relation-cardinality.component';

type RelationEnd = 'from' | 'to';

@Component({
  selector: 'nori-relationship-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, RelationCardinalityComponent, LucideTrash, TranslocoDirective, NgTemplateOutlet],
  templateUrl: './relationship-row.component.html',
  styleUrl: './relationship-row.component.scss',
  host: {
    tabindex: '-1',
    '(focusin)': 'hasFocusWithin.set(true)',
    '(focusout)': 'handleFocusOut($event)',
  },
})
export class RelationshipRowComponent {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly validation: ValidationBrowserService = inject(ValidationBrowserService);
  private readonly cardinalityPopovers: Signal<readonly RelationCardinalityComponent[]> =
    viewChildren(RelationCardinalityComponent);
  public readonly relation: InputSignal<Relation> = input.required();
  public readonly isIncoming: InputSignal<boolean> = input.required();
  public readonly isSelfRelation: InputSignal<boolean> = input.required();
  public readonly isReadOnly: InputSignal<boolean> = input.required();
  public readonly isDisabled: InputSignal<boolean> = input.required();
  public readonly inspect: OutputEmitterRef<void> = output();
  public readonly remove: OutputEmitterRef<void> = output();
  public readonly hasOpenCardinality: Signal<boolean> = computed((): boolean =>
    this.cardinalityPopovers().some((editor: RelationCardinalityComponent): boolean => editor.hasOpenCardinality()),
  );
  protected readonly hasFocusWithin: WritableSignal<boolean> = signal(false);
  public readonly isFocusedOrOpen: Signal<boolean> = computed((): boolean => this.hasOpenCardinality() || this.hasFocusWithin());

  protected readonly isSaving: Signal<boolean> = computed((): boolean =>
    this.cardinalityPopovers().some((editor: RelationCardinalityComponent): boolean => editor.isSaving()),
  );
  private readonly element: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly ends: readonly RelationEnd[] = ['from', 'to'];

  protected readonly issues: Signal<readonly string[]> = computed((): readonly string[] => {
    const modelId: string | undefined = this.workspace.store.currentModel()?.id;
    const relationId: string = this.relation().id;

    return [
      ...new Set(
        this.validation
          .findings()
          .filter(
            (finding: ValidationFinding): boolean =>
              finding.diagnostic.severity === 'error' &&
              finding.targets.some(
                (target: FindingTarget): boolean =>
                  target.kind === 'relation' && target.modelId === modelId && target.location.relationId === relationId,
              ),
          )
          .map((finding: ValidationFinding): string => finding.guidance),
      ),
    ];
  });

  public focusRelationship(): boolean {
    this.element.nativeElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.element.nativeElement.focus({ preventScroll: true });

    return true;
  }

  protected nodeInfo(end: RelationEnd): { name: string; colour: string } {
    const reference: string = this.relation()[end].nodeId;
    const node: Node | undefined = this.workspace.queries.resolveNode(reference);
    const colourKey: string = ModelRef.localId(node?.superTypes[0] ?? node?.id ?? reference);

    return {
      name: node?.name ?? reference,
      colour: this.workspace.store.currentNodeColours()[colourKey] ?? 'var(--color-base-content)',
    };
  }

  protected handleFocusOut(event: FocusEvent): void {
    const row: EventTarget | null = event.currentTarget;

    if (row instanceof HTMLElement && event.relatedTarget instanceof Element && row.contains(event.relatedTarget)) return;

    this.hasFocusWithin.set(false);
  }
}
