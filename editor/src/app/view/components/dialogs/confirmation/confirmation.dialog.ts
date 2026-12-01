import { ChangeDetectionStrategy, Component, inject, input, type InputSignal } from '@angular/core';
import { LucideCheck, LucideEraser, LucideX, LucideLayers } from '@lucide/angular';
import { Button, type ButtonSeverity } from '@sushi-kit/angular';
import { type AffectedModelLevel, type AffectedRelation, type AffectedProperty } from '../../../../utils/removal-summary';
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

/** Generic confirmation dialog configured with `ConfirmationOptions`. */
@Component({
  selector: 'nori-confirmation-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, ConfirmationContentComponent, LucideCheck, LucideEraser, LucideX, LucideLayers],
  templateUrl: './confirmation.dialog.html',
})
export class ConfirmationDialog {
  protected readonly dialogs: DialogService = inject(DialogService);

  public readonly options: InputSignal<ConfirmationOptions> = input.required();

  protected async handleAction(button: ConfirmationButton): Promise<void> {
    const action: ConfirmationButton['click'] = button.click;
    if (!action) {
      this.dialogs.close();
      return;
    }

    await this.dialogs.run(async (): Promise<void> => {
      await action();
    });
  }
}
