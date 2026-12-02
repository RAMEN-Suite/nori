import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
} from '@angular/core';

import { LucideArrowRight, LucideList, LucideShapes } from '@lucide/angular';
import { ModelRef, type Attribute, type Classifier, type Model, type Node, type Relation } from '@ramen-suite/core/model';
import { RamenModelFormat, type AnnotationShape } from '@ramen-suite/core/ramen';
import { Button } from '@sushi-kit/angular';

import { RefinementChipDirective } from '../../../../../directives/refinement-chip.directive';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { type FindingTarget } from '../../../../../utils/validation-findings';

interface LocationNode {
  readonly name: string;
  readonly colour: string;
  readonly target: FindingTarget;
}

/** Uses the relationship editor's chips and arrows to link an issue to its model elements. */
@Component({
  selector: 'nori-finding-location',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, RefinementChipDirective, LucideArrowRight, LucideList, LucideShapes],
  templateUrl: './finding-location.component.html',
  styleUrl: './finding-location.component.scss',
})
export class FindingLocationComponent {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  public readonly target: InputSignal<FindingTarget> = input.required();
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly inspect: OutputEmitterRef<FindingTarget> = output<FindingTarget>();
  private readonly model: Signal<Model | undefined> = computed((): Model | undefined =>
    this.workspace.store.models().find((model: Model): boolean => model.id === this.target().modelId),
  );
  protected readonly relation: Signal<Relation | undefined> = computed((): Relation | undefined =>
    this.model()?.relations.find((relation: Relation): boolean => relation.id === this.target().location.relationId),
  );
  protected readonly nodes: Signal<readonly LocationNode[]> = computed((): readonly LocationNode[] => {
    const relation: Relation | undefined = this.relation();
    const reference: string | undefined = this.target().location.nodeId;
    const references: readonly string[] = relation ? [relation.from.nodeId, relation.to.nodeId] : reference ? [reference] : [];

    return references.map((reference: string): LocationNode => this.node(reference));
  });
  protected readonly detailName: Signal<string> = computed((): string => {
    const target: FindingTarget = this.target();
    const node: Node | undefined = target.location.nodeId ? this.resolveNode(target.location.nodeId) : undefined;

    if (target.kind === 'property')
      return (
        node?.attributes.find((attribute: Attribute): boolean => attribute.id === target.location.attributeId)?.name ??
        target.name
      );

    const model: Model | undefined = this.model();

    return target.kind === 'shape' && RamenModelFormat.isDocument(model)
      ? (model.annotations.find((shape: AnnotationShape): boolean => shape.id === target.location.shapeId)?.type ?? target.name)
      : target.name;
  });

  private resolveNode(reference: string): Node | undefined {
    const owner: string = ModelRef.isQualified(reference) ? ModelRef.splitQualified(reference).modelId : this.target().modelId;
    const model: Model | undefined = this.workspace.store.models().find((model: Model): boolean => model.id === owner);

    return model?.classifiers.find(
      (node: Classifier): node is Node => node.id === ModelRef.localId(reference) && node.kind === 'Node',
    );
  }

  private node(reference: string): LocationNode {
    const node: Node | undefined = this.resolveNode(reference);
    const target: FindingTarget = this.target();
    const colourKey: string = ModelRef.localId(node?.superTypes[0] ?? node?.id ?? reference);

    return {
      name: node?.name ?? reference,
      colour: this.workspace.store.currentNodeColours()[colourKey] ?? 'var(--color-base-content)',
      target: {
        ...target,
        kind: 'node',
        name: node?.name ?? reference,
        location: { projectId: target.location.projectId, levelIndex: target.location.levelIndex, nodeId: reference },
      },
    };
  }
}
