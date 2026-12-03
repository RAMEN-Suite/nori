import { computed, inject, Injectable, linkedSignal, signal, type Signal, type Type, type WritableSignal } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';
import { type Model } from '@ramen-suite/core/model';

import { type ModelRecord } from '../../../models/model-record';
import {
  validationFindings,
  type FindingTarget,
  type ValidationFinding,
  type ValidationLevel,
} from '../../../utils/validation-findings';
import { type DataTypesDialog as TypesDialog } from '../../../view/components/dialogs/data-types/data-types.dialog';
import { DialogService } from '../../interaction/dialog.service';
import { NavigationService } from '../../interaction/navigation.service';
import { ProjectService } from '../../projects/project.service';
import { PropertyEditingService } from '../editing/property-editing.service';
import { WorkspaceService } from '../workspace.service';

/** Keeps the issue selection and list position when a user leaves to fix a finding. */
@Injectable({ providedIn: 'root' })
export class ValidationBrowserService {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly navigation: NavigationService = inject(NavigationService);
  private readonly editing: PropertyEditingService = inject(PropertyEditingService);
  private readonly translations: TranslocoService = inject(TranslocoService);

  public readonly selectedId: WritableSignal<string | null> = linkedSignal({
    source: this.projects.loadedProjectId,
    computation: (): string | null => null,
  });
  public readonly scrollTop: WritableSignal<number> = linkedSignal({
    source: this.projects.loadedProjectId,
    computation: (): number => 0,
  });
  public readonly isNavigating: WritableSignal<boolean> = signal(false);
  public readonly findings: Signal<readonly ValidationFinding[]> = computed((): readonly ValidationFinding[] => {
    const projectId: string | null = this.projects.loadedProjectId();
    const levels: readonly ValidationLevel[] = this.workspace.store.models().map((model: Model): ValidationLevel => ({
      model,
      levelIndex: this.projects.records().find((record: ModelRecord): boolean => record.gmodel.id === model.id)?.levelIndex ?? 0,
    }));

    return projectId ? validationFindings(this.workspace.queries.projectValidation()?.diagnostics ?? [], levels, projectId) : [];
  });
  public readonly selected: Signal<ValidationFinding | null> = computed(
    (): ValidationFinding | null =>
      this.findings().find((finding: ValidationFinding): boolean => finding.id === this.selectedId()) ?? null,
  );

  public select(finding: ValidationFinding): void {
    this.selectedId.set(finding.id);
    this.dialogs.isDetailsOpen.set(true);
  }

  public async inspect(target: FindingTarget): Promise<void> {
    if (this.isNavigating()) return;

    this.isNavigating.set(true);

    try {
      if (!(await this.dialogs.closeAndWait())) return;

      const navigated: boolean =
        this.editing.isOpen() && target.location.nodeId
          ? await this.editing.inspect(target.location, target.location.attributeId)
          : await this.navigation.navigateToLocation(target.location);

      if (!navigated) throw new Error(this.translations.translate('validation.navigationFailed'));

      await this.openEditor(target);
    } catch (error: unknown) {
      this.projects.reportError(error);
    } finally {
      this.isNavigating.set(false);
    }
  }

  private async openEditor(target: FindingTarget): Promise<void> {
    const location: FindingTarget['location'] = target.location;

    if (target.kind === 'datatype') {
      const { DataTypesDialog }: { DataTypesDialog: Type<TypesDialog> } =
        await import('../../../view/components/dialogs/data-types/data-types.dialog');

      this.dialogs.open(DataTypesDialog, {
        headerKey: 'editor.dataTypes.settings',
        size: 'settings',
        inputValues: { modelId: target.modelId, typeRef: target.typeRef },
      });
    } else if (target.kind === 'relation' && location.nodeId && location.relationId) {
      if (this.editing.isOpen()) {
        this.editing.focusRequest.set({ kind: 'relationship', relationId: location.relationId });
        this.editing.setSection('relationships');
      } else await this.editing.openRelationship(location.nodeId, location.relationId);
    } else if (location.shapeId) {
      this.editing.focusRequest.set(
        location.attributeId
          ? { kind: 'shapeProperty', shapeId: location.shapeId, attributeId: location.attributeId }
          : { kind: 'annotation', shapeId: location.shapeId },
      );

      if (this.editing.isOpen()) this.editing.setSection('shapes');
      else this.editing.open(null, 'shapes');
    } else if (location.nodeId) {
      this.editing.focusRequest.set(location.attributeId ? { kind: 'property', attributeId: location.attributeId } : null);

      if (this.editing.isOpen()) {
        this.editing.select(location.attributeId);
        this.editing.setSection('properties');
      } else this.editing.open(location.attributeId);
    }
  }
}
