import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  type InputSignal,
  type OnInit,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective } from '@jsverse/transloco';
import { type Relation } from '@ramen-suite/core/model';
import { DialogService, type OpenDialog } from '../../../../services/interaction/dialog.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../services/workspace/workspace.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { descriptionValue, isDescriptionValid } from '../../../../utils/descriptions';
import { DescriptionFieldComponent } from '../../shared/description-field/description-field.component';

@Component({
  selector: 'nori-relation-edit-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslocoDirective, DescriptionFieldComponent],
  templateUrl: './relation-edit.dialog.html',
})
export class RelationEditDialog implements OnInit {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly context: WorkspaceContext | null = this.workspace.context();
  protected readonly dialogs: DialogService = inject(DialogService);
  public readonly relation: InputSignal<Relation> = input.required();
  public readonly editable: InputSignal<boolean> = input(false);
  protected readonly draftDescription: WritableSignal<string> = signal('');
  private readonly projects: ProjectService = inject(ProjectService);
  private saveQueue: Promise<void> = Promise.resolve();
  private lastSaved: string = '';
  private latestDraft: string = '';

  public ngOnInit(): void {
    this.draftDescription.set(this.relation().description ?? '');
    this.lastSaved = this.relation().description ?? '';
  }

  protected updateDescription(value: string): void {
    this.draftDescription.set(value);
    this.saveChanges();
  }

  private saveChanges(): void {
    const context: WorkspaceContext | null = this.context;
    if (!context || !this.editable() || !this.workspace.isCurrent(context) || !isDescriptionValid(this.draftDescription()))
      return;
    const patch: { description: string } = { description: descriptionValue(this.draftDescription()) };
    const snapshot: string = patch.description;
    const reference: string = this.relation().id;
    const dialog: OpenDialog | null = this.dialogs.current();
    this.latestDraft = snapshot;
    this.saveQueue = this.saveQueue.then(async (): Promise<void> => {
      if (snapshot !== this.latestDraft || snapshot === this.lastSaved || !this.workspace.isCurrent(context)) return;
      try {
        await this.workspace.actions.updateRelation(reference, patch);
        this.lastSaved = snapshot;
        if (this.dialogs.current() === dialog) this.dialogs.error.set(null);
      } catch (error: unknown) {
        if (this.dialogs.current() === dialog) this.dialogs.error.set(error instanceof Error ? error.message : String(error));
        else this.projects.reportError(error);
      }
    });
  }
}
