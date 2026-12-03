import { ChangeDetectionStrategy, Component, inject, input, signal, type WritableSignal, type InputSignal } from '@angular/core';

import { LucideCheck, LucideEraser, LucideX, LucideLayers } from '@lucide/angular';
import { Button, Spinner, type ButtonSeverity } from '@sushi-kit/angular';

import { type AffectedModelLevel, type AffectedRelation, type AffectedProperty } from '../../../../utils/removal-summary';
import { paintBeforeWork } from '../../../../utils/browser-tasks';
import { type ConfirmationMessage } from '../../../../models/confirmation-message';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { ConfirmationContentComponent, type AffectedNode } from './confirmation-content/confirmation-content.component';

export interface ConfirmationOptions {
  title: string;
  message: ConfirmationMessage;
  details?: readonly string[];
  note?: string;
  propertyLabels?: { singular: string; plural: string; title: string };
  affectedNodes?: readonly AffectedNode[];
  affectedRelations?: readonly AffectedRelation[];
  affectedLevels?: readonly AffectedModelLevel[];
  affectedProperties?: readonly AffectedProperty[];
  buttons: ConfirmationButton[][];
}

export interface ConfirmationButton {
  label: string;
  icon?: 'check' | 'layers';
  severity?: ButtonSeverity;
  variant?: 'outlined' | 'text';
  click?: () => void | Promise<void>;
}

@Component({
  selector: 'nori-confirmation-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Spinner, ConfirmationContentComponent, LucideCheck, LucideEraser, LucideX, LucideLayers],
  templateUrl: './confirmation.dialog.html',
})
export class ConfirmationDialog {
  public static readonly dialogLayout: string = 'split';
  protected readonly dialogs: DialogService = inject(DialogService);

  protected readonly activeButton: WritableSignal<ConfirmationButton | null> = signal(null);
  public readonly options: InputSignal<ConfirmationOptions> = input.required();

  protected async handleAction(button: ConfirmationButton): Promise<void> {
    if (this.dialogs.isPending()) return;

    const action: ConfirmationButton['click'] = button.click;

    if (!action) {
      this.dialogs.close();

      return;
    }

    this.activeButton.set(button);
    await this.dialogs.run(async (): Promise<void> => {
      await paintBeforeWork();
      await action();
    });
    this.activeButton.set(null);
  }
}
