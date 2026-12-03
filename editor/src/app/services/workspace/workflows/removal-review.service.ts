import { inject, Injectable, Injector, signal, type Type, type WritableSignal } from '@angular/core';

import { type WorkspaceLocation } from '../../../models/workspace-location';
import { DialogService } from '../../interaction/dialog.service';
import { NavigationService } from '../../interaction/navigation.service';
import { ProjectService } from '../../projects/project.service';
import { type GraphToolsService as GraphTools } from '../editing/graph-tools.service';
import { PropertyEditingService } from '../editing/property-editing.service';

/** Closes a removal preview for normal inspection; deleting later starts a fresh preview. */
@Injectable({ providedIn: 'root' })
export class RemovalReviewService {
  private readonly navigation: NavigationService = inject(NavigationService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly editing: PropertyEditingService = inject(PropertyEditingService);
  private readonly injector: Injector = inject(Injector);
  private readonly isInspecting: WritableSignal<boolean> = signal(false);

  public async inspect(location: WorkspaceLocation): Promise<void> {
    if (!this.dialogs.current() || this.dialogs.isPending() || this.isInspecting()) return;

    this.isInspecting.set(true);

    try {
      // Graph tools open confirmation dialogs; load them here to avoid a component import cycle.
      const { GraphToolsService }: { GraphToolsService: Type<GraphTools> } = await import('../editing/graph-tools.service');

      this.injector.get(GraphToolsService).exit();
      this.dialogs.close();
      await this.openInspection(location);
    } catch (error: unknown) {
      this.projects.reportError(error);
    } finally {
      this.isInspecting.set(false);
    }
  }

  private async openInspection(location: WorkspaceLocation): Promise<boolean> {
    const inEditor: boolean = !!location.nodeId && !location.relationId && this.editing.current() !== null;

    if (!inEditor) this.editing.closeOnNavigation();

    const navigated: boolean = inEditor
      ? await this.editing.inspect(location, location.attributeId)
      : await this.navigation.navigateToLocation(location);

    if (navigated) this.openProperty(location, inEditor);

    return navigated;
  }
  private openProperty(location: WorkspaceLocation, inEditor: boolean): void {
    if (!location.attributeId) return;

    if (location.shapeId)
      this.editing.focusRequest.set({ kind: 'shapeProperty', shapeId: location.shapeId, attributeId: location.attributeId });

    const section: 'shapes' | 'properties' = location.shapeId ? 'shapes' : 'properties';

    if (inEditor) {
      this.editing.setSection(section);

      if (!location.shapeId) this.editing.focusRequest.set({ kind: 'property', attributeId: location.attributeId });
    } else this.editing.open(location.attributeId, section);
  }
}
