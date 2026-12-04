import { ChangeDetectionStrategy, Component, effect, inject, type OnInit, signal, type WritableSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideArrowUpRight, LucideBoxes, LucideCodeXml, LucideFileBraces, LucideFolderOpen, LucidePlus } from '@lucide/angular';
import { Button, Card, Message } from '@sushi-kit/angular';

import { LogoMaskDirective } from '../../../directives/logo-mask.directive';
import { environment } from '../../../../environments/environment';
import { ExternalLinkDirective } from '../../../directives/external-link.directive';
import { NavigationService } from '../../../services/interaction/navigation.service';
import { NotificationService } from '../../../services/interaction/notification.service';
import { ProjectService } from '../../../services/projects/project.service';
import { ApplicationState } from '../../../states/application.state';
import { WindowState } from '../../../states/window.state';
import { errorMessage } from '../../../utils/error-message';
import { readJsonFile, takeChosenFile } from '../../../utils/file-input';
import { ProjectImportError } from '../../../utils/project-import';
import { type DroppedRule } from '../../../utils/rule-import';
import { BrandIllustrationComponent } from '../../components/projects/brand-illustration/brand-illustration.component';
import { EntryBackdropComponent } from '../../components/projects/entry-backdrop/entry-backdrop.component';
import { LogoIntroComponent } from '../../components/projects/logo-intro/logo-intro.component';
import { SettingsButtonComponent } from '../../components/shell/settings-button/settings-button.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-home',
  imports: [
    LogoMaskDirective,
    RouterLink,
    TranslocoDirective,
    Button,
    Card,
    Message,
    LucideArrowUpRight,
    LucideBoxes,
    LucideCodeXml,
    LucideFileBraces,
    LucideFolderOpen,
    LucidePlus,
    ExternalLinkDirective,
    BrandIllustrationComponent,
    LogoIntroComponent,
    EntryBackdropComponent,
    SettingsButtonComponent,
  ],
  templateUrl: './home.screen.html',
  styleUrls: ['../../components/projects/styles/entry-shell.scss', './home.screen.scss'],
})
export class HomeScreen implements OnInit {
  private readonly router: Router = inject(Router);
  private readonly application: ApplicationState = inject(ApplicationState);
  private readonly windowState: WindowState = inject(WindowState);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly navigation: NavigationService = inject(NavigationService);
  private readonly notifications: NotificationService = inject(NotificationService);

  protected readonly isIntroVisible: WritableSignal<boolean> = signal(
    this.router.lastSuccessfulNavigation() === null && this.application.isMotionEnabled(),
  );
  protected readonly playLogoIntro: boolean = this.isIntroVisible();
  protected readonly isIntroPlaying: WritableSignal<boolean> = signal(this.isIntroVisible());
  protected readonly isImporting: WritableSignal<boolean> = signal(false);
  protected readonly importError: WritableSignal<string | null> = signal(null);
  protected readonly resources: readonly {
    readonly icon: 'schema' | 'suite' | 'core';
    readonly label: string;
    readonly url: string;
  }[] = [
    { icon: 'schema', label: 'RAMEN Schema', url: environment.schemaURL },
    { icon: 'suite', label: 'RAMEN Suite', url: environment.repositoryURL },
    { icon: 'core', label: 'RAMEN Core', url: environment.coreURL },
  ];

  public constructor() {
    effect((): void => {
      if (!this.application.isMotionEnabled()) this.isIntroVisible.set(false);
    });
  }

  protected finishIntro(): void {
    this.isIntroVisible.set(false);
  }

  public ngOnInit(): void {
    this.windowState.setTitle('');
  }

  protected async handleImport(input: HTMLInputElement): Promise<void> {
    const file: File | undefined = takeChosenFile(input);

    if (!file || this.isImporting()) return;

    this.isImporting.set(true);
    this.importError.set(null);

    try {
      const contents: unknown = await readJsonFile(file);
      const { projectId, droppedRules }: { projectId: string; droppedRules: readonly DroppedRule[] } =
        await this.projects.importProject(contents);

      await this.navigation.navigateToProject(projectId);

      if (droppedRules.length)
        this.notifications.show({
          status: 'warning',
          message: this.translations.translate('home.droppedRules', {
            rules: droppedRules.map((rule: DroppedRule): string => `${rule.owner} (${rule.keyword})`).join(', '),
          }),
        });
    } catch (error: unknown) {
      this.importError.set(
        error instanceof ProjectImportError
          ? this.translations.translate('home.importFileError', { message: errorMessage(error, this.translations) })
          : this.translations.translate('home.importError'),
      );
    } finally {
      this.isImporting.set(false);
    }
  }
}
