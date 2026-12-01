import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
  type InputSignal,
  type OutputEmitterRef,
  type WritableSignal,
  DestroyRef,
} from '@angular/core';
import { FormsModule, type NgForm } from '@angular/forms';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucidePlus } from '@lucide/angular';
import { type Model } from '@ramen-suite/core/model';
import { RAMEN_MODEL } from '@ramen-suite/core/ramen';
import { Button, Card, Checkbox, Input, Message } from '@sushi-kit/angular';

import { createCorrespondenceModel } from '../../../../examples/correspondence';
import { type Manifest, type CreateManifest } from '../../../../models/manifest';
import { NavigationService } from '../../../../services/interaction/navigation.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { isDescriptionValid } from '../../../../utils/descriptions';
import { SettingsHeadingDirective } from '../../shared/settings-layout/settings-heading.directive';
import { DescriptionFieldComponent } from '../../shared/description-field/description-field.component';
import { ProjectAlternativeComponent } from '../project-alternative/project-alternative.component';

/** Form that creates a project, optionally from the correspondence example. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-project-create',
  imports: [
    SettingsHeadingDirective,
    FormsModule,
    TranslocoDirective,
    Button,
    Card,
    Checkbox,
    Input,
    Message,
    DescriptionFieldComponent,
    LucidePlus,
    ProjectAlternativeComponent,
  ],
  templateUrl: './project-create.component.html',
  styleUrls: ['../styles/entry-shell.scss', '../styles/project-entry.scss'],
})
export class ProjectCreateComponent {
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly navigation: NavigationService = inject(NavigationService);

  public readonly alternativeVisible: InputSignal<boolean> = input(true);
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly showAlternative: OutputEmitterRef<void> = output();
  public readonly busyChange: OutputEmitterRef<boolean> = output<boolean>();

  protected readonly name: WritableSignal<string> = signal('');
  protected readonly description: WritableSignal<string> = signal('');
  protected readonly isBusy: WritableSignal<boolean> = signal(false);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly isExampleEnabled: WritableSignal<boolean> = signal(false);

  protected isDescriptionValid(): boolean {
    return isDescriptionValid(this.description());
  }

  protected isNameValid(): boolean {
    return this.name().trim().length >= 3;
  }

  protected async handleCreateProject(form: NgForm): Promise<void> {
    if (form.invalid || !this.isNameValid() || !this.isDescriptionValid() || this.isBusy() || this.disabled()) return;

    const input: CreateManifest = {
      name: this.name().trim(),
      description: this.description().trim(),
      metamodelName: RAMEN_MODEL.name,
      metamodelId: RAMEN_MODEL.id,
      metamodelVersion: RAMEN_MODEL.version,
    };
    const example: Model | undefined = this.isExampleEnabled() ? createCorrespondenceModel() : undefined;

    this.isBusy.set(true);
    this.busyChange.emit(true);
    this.error.set(null);

    try {
      const manifest: Manifest = await this.projects.createProject(input, example);

      await this.navigation.navigateToProject(manifest.projectId);
    } catch {
      this.error.set(this.translations.translate('create.error'));
    } finally {
      this.isBusy.set(false);

      // A successful create navigates away and destroys this component.
      if (!this.destroyRef.destroyed) this.busyChange.emit(false);
    }
  }
}
