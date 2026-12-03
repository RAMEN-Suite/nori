import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  viewChild,
  type ElementRef,
  type Signal,
} from '@angular/core';

import { TranslocoDirective } from '@jsverse/transloco';
import {
  LucideBox,
  LucideDynamicIcon,
  LucideGitBranch,
  LucideLayers,
  LucideList,
  LucideShapes,
  LucideTags,
  LucideX,
  type LucideIconData,
} from '@lucide/angular';
import { Button, Card, DialogHeader, Message } from '@sushi-kit/angular';

import { ScrollOverflowDirective } from '../../../../directives/scroll-overflow.directive';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { ValidationBrowserService } from '../../../../services/workspace/workflows/validation-browser.service';
import { type FindingTarget, type ValidationFinding } from '../../../../utils/validation-findings';
import { ScrollHintsComponent } from '../../shared/scroll-hints/scroll-hints.component';
import { SettingsHeadingDirective } from '../../shared/settings-layout/settings-heading.directive';
import { FindingLocationComponent } from './finding-location/finding-location.component';

@Component({
  selector: 'nori-model-diagnostics-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoDirective,
    Button,
    DialogHeader,
    Card,
    SettingsHeadingDirective,
    Message,
    ScrollOverflowDirective,
    ScrollHintsComponent,
    LucideDynamicIcon,
    LucideLayers,
    LucideX,
    FindingLocationComponent,
  ],
  templateUrl: './model-diagnostics.dialog.html',
  styleUrl: './model-diagnostics.dialog.scss',
})
export class ModelDiagnosticsDialog {
  protected readonly browser: ValidationBrowserService = inject(ValidationBrowserService);
  protected readonly dialogs: DialogService = inject(DialogService);
  protected readonly categoryIcons: Readonly<Record<FindingTarget['kind'], LucideIconData>> = {
    model: LucideLayers.icon,
    node: LucideBox.icon,
    property: LucideList.icon,
    relation: LucideGitBranch.icon,
    datatype: LucideShapes.icon,
    shape: LucideTags.icon,
  };
  private readonly list: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>('issueList');

  public constructor() {
    effect((): void => {
      if (!this.dialogs.isDetailsOpen() && this.browser.selected()) this.closeDetails();
    });

    afterNextRender((): void => {
      const list: HTMLElement | undefined = this.list()?.nativeElement;

      if (list) list.scrollTop = this.browser.scrollTop();
    });
  }

  protected select(finding: ValidationFinding): void {
    this.browser.select(finding);
  }

  protected closeDetails(): void {
    this.list()?.nativeElement.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus({ preventScroll: true });

    this.browser.selectedId.set(null);
    this.dialogs.isDetailsOpen.set(false);
  }

  protected rememberScroll(): void {
    this.browser.scrollTop.set(this.list()?.nativeElement.scrollTop ?? 0);
  }
}
