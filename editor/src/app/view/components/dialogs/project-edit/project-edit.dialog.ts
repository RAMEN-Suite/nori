import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  type WritableSignal,
  type InputSignal,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { Input } from '@sushi-kit/angular';
import { type Manifest, type UpdateManifest } from '../../../../models/manifest';
import { DialogService, type OpenDialog } from '../../../../services/interaction/dialog.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { isDescriptionValid } from '../../../../utils/descriptions';
import { SettingsHeadingDirective } from '../../shared/settings-layout/settings-heading.directive';
import { DescriptionFieldComponent } from '../../shared/description-field/description-field.component';

/** Dialog for project name and description. */
@Component({
  selector: 'nori-project-edit-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsHeadingDirective, FormsModule, TranslocoDirective, Input, DescriptionFieldComponent],
  templateUrl: './project-edit.dialog.html',
})
export class ProjectEditDialog implements OnInit {
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private saveQueue: Promise<void> = Promise.resolve();
  private lastSaved: string = '';
  private latestDraft: string = '';
  private readonly dialogs: DialogService = inject(DialogService);

  public readonly project: InputSignal<Manifest> = input.required();

  protected readonly name: WritableSignal<string> = signal('');
  protected readonly description: WritableSignal<string> = signal('');

  public ngOnInit(): void {
    this.name.set(this.project().name);
    this.description.set(this.project().description);
    this.lastSaved = this.snapshot(this.project().projectId, this.project());
  }

  protected update(field: keyof UpdateManifest, value: string): void {
    this[field].set(value);
    this.saveChanges();
  }

  protected saveChanges(): void {
    const projectId: string = this.project().projectId;
    const draft: UpdateManifest = { name: this.name().trim(), description: this.description().trim() };
    if (draft.name.length < 3 || draft.name.length > 70 || !isDescriptionValid(this.description())) return;
    const snapshot: string = this.snapshot(projectId, draft);
    const dialog: OpenDialog | null = this.dialogs.current();
    this.latestDraft = snapshot;
    this.saveQueue = this.saveQueue.then(async (): Promise<void> => {
      if (snapshot !== this.latestDraft || snapshot === this.lastSaved) return;
      try {
        await this.projects.updateProject(projectId, draft);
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

  private snapshot(projectId: string, draft: UpdateManifest): string {
    return JSON.stringify([projectId, draft.name.trim(), draft.description.trim()]);
  }
}
