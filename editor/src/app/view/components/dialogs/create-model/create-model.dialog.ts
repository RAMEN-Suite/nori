import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  model,
  untracked,
  type ModelSignal,
  signal,
  type WritableSignal,
  type Signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucidePlus, LucideX } from '@lucide/angular';
import { RAMEN_MODEL } from '@ramen-suite/core/ramen';
import { Button, Input } from '@sushi-kit/angular';

import { isDescriptionValid } from '../../../../utils/descriptions';
import { DescriptionFieldComponent } from '../../shared/description-field/description-field.component';
import { type ModelRecord } from '../../../../models/model-record';
import { DialogService, type OpenDialog } from '../../../../services/interaction/dialog.service';
import { NavigationService } from '../../../../services/interaction/navigation.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { type CreateLevelInput } from '../../../../services/workspace/model/workspace-actions.service';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';

const MODEL_VERSION_PATTERN: RegExp = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[\da-zA-Z.-]+)?(?:\+[\da-zA-Z.-]+)?$/;

/** Dialog that creates a model level or edits the selected level's name and description. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-create-model-dialog',
  imports: [DescriptionFieldComponent, LucidePlus, LucideX, TranslocoDirective, Input, Button, FormsModule],
  templateUrl: './create-model.dialog.html',
})
export class CreateModelDialog {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly projects: ProjectService = inject(ProjectService);
  protected readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private saveQueue: Promise<void> = Promise.resolve();
  private lastSaved: string = '';
  private latestDraft: string = '';
  private editingRecord: ModelRecord | null = null;
  private readonly navigation: NavigationService = inject(NavigationService);

  public readonly currentLevelIndex: ModelSignal<number | undefined> = model();

  protected readonly isSubmitted: WritableSignal<boolean> = signal(false);
  protected readonly draftModel: WritableSignal<CreateLevelInput> = signal({
    name: '',
    description: '',
    version: '1.0.0',
    uri: 'https://example.com/',
  });

  protected readonly parentName: Signal<string> = computed(
    (): string => this.workspace.store.getCreationParent()?.getModel().name ?? RAMEN_MODEL.name,
  );

  public constructor() {
    effect((): void => {
      const currentLevelIndex: number | undefined = this.currentLevelIndex();

      if (currentLevelIndex === undefined) return;

      untracked((): void => {
        const existing: ModelRecord | undefined = this.projects.recordsByLevelIndex().get(currentLevelIndex);

        if (!existing) return;

        this.editingRecord = existing;
        const input: CreateLevelInput = {
          name: existing.name,
          description: existing.gmodel.description ?? '',
          uri: existing.gmodel.$id,
          version: existing.gmodel.version,
        };

        this.draftModel.set(input);
        this.lastSaved = JSON.stringify(input);
      });
    });
  }

  protected updateDraft(changes: Partial<CreateLevelInput>): void {
    this.draftModel.update((draft: CreateLevelInput): CreateLevelInput => ({ ...draft, ...changes }));
    this.saveChanges();
  }

  protected isModelNameValid(): boolean {
    const modelName: string = this.draftModel().name.trim();

    return modelName.length >= 3 && modelName.length <= 70;
  }

  protected isVersionValid(): boolean {
    const version: string = this.draftModel().version.trim();

    return version !== '' && MODEL_VERSION_PATTERN.test(version);
  }

  protected isUriValid(): boolean {
    const uri: string = this.draftModel().uri.trim();

    return uri !== '' && URL.canParse(uri);
  }

  protected isFormValid(): boolean {
    return (
      isDescriptionValid(this.draftModel().description ?? '') &&
      this.isModelNameValid() &&
      this.isVersionValid() &&
      this.isUriValid()
    );
  }

  protected setDescription(description: string): void {
    this.updateDraft({ description });
  }

  protected handleClose(): void {
    this.dialogs.close();
  }

  protected async handleSave(): Promise<void> {
    if (this.currentLevelIndex() !== undefined) return this.saveChanges();

    this.isSubmitted.set(true);

    if (!this.isFormValid() || this.dialogs.isPending()) return;

    await this.dialogs.run(async (): Promise<void> => {
      const createdLevelIndex: number = await this.workspace.actions.createLevel(this.draftModel());

      await this.navigation.navigateToLevel(createdLevelIndex);
    });
  }

  private saveChanges(): void {
    const record: ModelRecord | null = this.editingRecord;

    if (this.currentLevelIndex() === undefined || !record || !this.isFormValid()) return;

    const draft: CreateLevelInput = { ...this.draftModel() };
    const snapshot: string = JSON.stringify(draft);
    const dialog: OpenDialog | null = this.dialogs.current();

    this.latestDraft = snapshot;
    this.saveQueue = this.saveQueue.then(async (): Promise<void> => {
      if (snapshot !== this.latestDraft || snapshot === this.lastSaved || !this.isEditingRecordCurrent(record)) return;

      try {
        await this.workspace.actions.updateLevel(record.levelIndex, draft);
        this.lastSaved = snapshot;

        if (this.dialogs.current() === dialog) this.dialogs.error.set(null);
      } catch (error: unknown) {
        if (this.dialogs.current() === dialog) {
          this.dialogs.error.set(
            error instanceof Error ? error.message : this.translations.translate('common.notificationTitles.error'),
          );
        } else {
          this.projects.reportError(error);
        }
      }
    });
  }

  private isEditingRecordCurrent(record: ModelRecord): boolean {
    const current: ModelRecord | undefined = this.projects.recordsByLevelIndex().get(record.levelIndex);

    return (
      this.projects.selectedProjectId() === record.projectId &&
      current?.projectId === record.projectId &&
      current.modelId === record.modelId
    );
  }
}
