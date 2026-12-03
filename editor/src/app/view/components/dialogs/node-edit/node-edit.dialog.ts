import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  input,
  signal,
  type InputSignal,
  type OnInit,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { ModelNames, type Node } from '@ramen-suite/core/model';
import { Input } from '@sushi-kit/angular';

import { NameConflictError } from '../../../../models/name-conflict-error';
import { DialogService, type OpenDialog } from '../../../../services/interaction/dialog.service';
import { NameConflictFeedbackService } from '../../../../services/interaction/name-conflict-feedback.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../services/workspace/workspace.service';
import { descriptionValue, isDescriptionValid } from '../../../../utils/descriptions';
import { errorMessage } from '../../../../utils/error-message';
import { nameLength } from '../../../../utils/model-names';
import { DescriptionFieldComponent } from '../../shared/description-field/description-field.component';
import { SettingsHeadingDirective } from '../../shared/settings-layout/settings-heading.directive';

@Component({
  selector: 'nori-node-edit-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsHeadingDirective, FormsModule, TranslocoDirective, Input, DescriptionFieldComponent],
  templateUrl: './node-edit.dialog.html',
})
export class NodeEditDialog implements OnInit {
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly injector: Injector = inject(Injector);
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly context: WorkspaceContext | null = this.workspace.context();
  protected readonly dialogs: DialogService = inject(DialogService);

  public readonly node: InputSignal<Node> = input.required();
  public readonly reference: InputSignal<string> = input.required();
  public readonly editable: InputSignal<boolean> = input(false);

  protected readonly draftName: WritableSignal<string> = signal('');
  protected readonly draftDescription: WritableSignal<string> = signal('');
  protected readonly nameIssue: Signal<string | null> = computed(
    (): 'editor.classifierNameInvalid' | 'editor.nodeNameRequired' | 'editor.nodeNameTaken' | null => {
      const name: string = ModelNames.normaliseClassifierName(this.draftName().trim());

      if (!name) return 'editor.nodeNameRequired';

      if (nameLength(name) > ModelNames.CLASSIFIER_MAX_LENGTH) return 'editor.classifierNameInvalid';

      return null;
    },
  );
  private readonly projects: ProjectService = inject(ProjectService);
  private saveQueue: Promise<void> = Promise.resolve();
  private lastSaved: string = '';
  private latestDraft: string = '';
  private conflicts: NameConflictFeedbackService | undefined;

  public constructor() {
    inject(DestroyRef).onDestroy((): void => this.conflicts?.dismiss());
  }

  public ngOnInit(): void {
    this.draftName.set(this.node().name);
    this.draftDescription.set(this.node().description ?? '');
    this.lastSaved = JSON.stringify({ name: this.node().name, description: this.node().description ?? '' });
  }

  protected updateName(value: string): void {
    this.conflicts?.dismiss();
    this.draftName.set(value);
    this.saveChanges();
  }

  protected updateDescription(value: string): void {
    this.draftDescription.set(value);
    this.saveChanges();
  }

  private saveChanges(): void {
    const context: WorkspaceContext | null = this.context;

    if (!context || !this.editable() || !this.workspace.isCurrent(context) || !isDescriptionValid(this.draftDescription()))
      return;

    if (this.nameIssue()) return;

    const patch: { name: string; description: string } = {
      name: ModelNames.toPascalName(this.draftName().trim()),
      description: descriptionValue(this.draftDescription()),
    };
    const snapshot: string = JSON.stringify(patch);
    const reference: string = this.reference();
    const dialog: OpenDialog | null = this.dialogs.current();

    this.latestDraft = snapshot;
    this.saveQueue = this.saveQueue.then(async (): Promise<void> => {
      if (snapshot !== this.latestDraft || snapshot === this.lastSaved || !this.workspace.isCurrent(context)) return;

      try {
        await this.workspace.actions.updateNode(reference, patch);
        this.lastSaved = snapshot;

        if (this.dialogs.current() === dialog) this.dialogs.error.set(null);
      } catch (error: unknown) {
        this.handleSaveError(error, dialog);
      }
    });
  }

  private handleSaveError(error: unknown, dialog: OpenDialog | null): void {
    if (error instanceof NameConflictError && this.dialogs.current() === dialog) {
      this.conflicts = this.injector.get(NameConflictFeedbackService);
      this.conflicts.show(error, (): void => this.dialogs.close());
    } else if (this.dialogs.current() === dialog) {
      this.dialogs.error.set(errorMessage(error, this.translations));
    } else this.projects.reportError(error);
  }
}
