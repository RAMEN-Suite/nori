import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type InputSignal,
  type OnInit,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TranslocoDirective } from '@jsverse/transloco';
import { ModelNames, type Node } from '@ramen-suite/core/model';
import { Input } from '@sushi-kit/angular';

import { DialogService, type OpenDialog } from '../../../../services/interaction/dialog.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../services/workspace/workspace.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { nameLength } from '../../../../utils/model-names';
import { descriptionValue, isDescriptionValid } from '../../../../utils/descriptions';
import { DescriptionFieldComponent } from '../../shared/description-field/description-field.component';

@Component({
  selector: 'nori-node-edit-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslocoDirective, Input, DescriptionFieldComponent],
  templateUrl: './node-edit.dialog.html',
})
export class NodeEditDialog implements OnInit {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly context: WorkspaceContext | null = this.workspace.context();
  protected readonly dialogs: DialogService = inject(DialogService);

  public readonly node: InputSignal<Node> = input.required();
  public readonly reference: InputSignal<string> = input.required();
  public readonly editable: InputSignal<boolean> = input(false);

  protected readonly draftName: WritableSignal<string> = signal('');
  protected readonly draftDescription: WritableSignal<string> = signal('');
  protected readonly hasDuplicateName: Signal<boolean> = computed((): boolean => {
    const name: string = ModelNames.toPascalName(this.draftName().trim());

    return this.workspace.queries
      .currentNodes()
      .some((entry: Node): boolean => entry.id !== this.node().id && entry.name === name);
  });
  protected readonly nameIssue: Signal<string | null> = computed(
    (): 'editor.classifierNameInvalid' | 'editor.nodeNameRequired' | 'editor.nodeNameTaken' | null => {
      const name: string = ModelNames.normaliseClassifierName(this.draftName().trim());

      if (!name) return 'editor.nodeNameRequired';

      if (nameLength(name) > ModelNames.CLASSIFIER_MAX_LENGTH) return 'editor.classifierNameInvalid';

      return this.hasDuplicateName() ? 'editor.nodeNameTaken' : null;
    },
  );
  private readonly projects: ProjectService = inject(ProjectService);
  private saveQueue: Promise<void> = Promise.resolve();
  private lastSaved: string = '';
  private latestDraft: string = '';

  public ngOnInit(): void {
    this.draftName.set(this.node().name);
    this.draftDescription.set(this.node().description ?? '');
    this.lastSaved = JSON.stringify({ name: this.node().name, description: this.node().description ?? '' });
  }

  protected updateName(value: string): void {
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
        if (this.dialogs.current() === dialog) this.dialogs.error.set(error instanceof Error ? error.message : String(error));
        else this.projects.reportError(error);
      }
    });
  }
}
