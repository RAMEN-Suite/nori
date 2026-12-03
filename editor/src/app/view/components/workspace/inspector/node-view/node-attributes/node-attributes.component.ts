import { ChangeDetectionStrategy, Component, computed, inject, type Signal } from '@angular/core';

import { TranslocoDirective } from '@jsverse/transloco';
import { LucidePencil } from '@lucide/angular';
import type { Attribute, Node } from '@ramen-suite/core/model';
import { Button, Divider, List, ListItemTemplate, type ListTrackBy } from '@sushi-kit/angular';

import { ScrollOverflowDirective } from '../../../../../../directives/scroll-overflow.directive';
import { ProjectService } from '../../../../../../services/projects/project.service';
import { PropertyEditingService } from '../../../../../../services/workspace/editing/property-editing.service';
import { WorkspaceService } from '../../../../../../services/workspace/workspace.service';
import { groupBy } from '../../../../../../utils/collections';
import { ScrollHintsComponent } from '../../../../shared/scroll-hints/scroll-hints.component';
import { NodeAttributeComponent } from './node-attribute/node-attribute.component';
import { EmptyStateComponent } from '../../../../shared/empty-state/empty-state.component';

interface InspectorProperty {
  readonly attribute: Attribute;
  readonly levelIndex: number;
  readonly nodeId: string;
}

interface InspectorPropertyGroup {
  readonly levelIndex: number;
  readonly modelName: string | null;
  readonly properties: readonly InspectorProperty[];
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-node-attributes',
  imports: [
    EmptyStateComponent,
    ScrollOverflowDirective,
    ScrollHintsComponent,
    TranslocoDirective,
    Divider,
    List,
    ListItemTemplate,
    NodeAttributeComponent,
    Button,
    LucidePencil,
  ],
  templateUrl: './node-attributes.component.html',
  styleUrl: './node-attributes.component.scss',
})
export class NodeAttributesComponent {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly projects: ProjectService = inject(ProjectService);
  protected readonly propertyEditing: PropertyEditingService = inject(PropertyEditingService);

  protected readonly propertyGroups: Signal<readonly InspectorPropertyGroup[]> = computed(
    (): readonly InspectorPropertyGroup[] => {
      const node: Node | null = this.workspace.queries.currentNode();

      if (!node) return [];

      const levelIndex: number = this.workspace.queries.nodeOwner()?.levelIndex ?? 0;
      const inherited: readonly InspectorProperty[] = [...this.workspace.queries.inheritedAttributes().values()].flat();
      const own: InspectorProperty[] = node.attributes.map((attribute: Attribute): InspectorProperty => ({
        attribute,
        levelIndex,
        nodeId: node.id,
      }));
      const groups: ReadonlyMap<number, readonly InspectorProperty[]> = groupBy(
        [...inherited, ...own],
        (property: InspectorProperty): number => property.levelIndex,
      );

      return [...groups]
        .sort(
          ([left]: [number, readonly InspectorProperty[]], [right]: [number, readonly InspectorProperty[]]): number =>
            left - right,
        )
        .map(([levelIndex, properties]: [number, readonly InspectorProperty[]]): InspectorPropertyGroup => ({
          levelIndex,
          modelName: this.projects.recordsByLevelIndex().get(levelIndex)?.name ?? null,
          properties,
        }));
    },
  );

  protected readonly trackProperty: ListTrackBy<InspectorProperty> = (_index: number, property: InspectorProperty): string =>
    `${property.nodeId}:${property.attribute.id}`;
}
