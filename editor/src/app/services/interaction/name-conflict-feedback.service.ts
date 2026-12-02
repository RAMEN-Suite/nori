import { inject, Injectable, type Type } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';

import { type NameConflictError } from '../../models/name-conflict-error';
import { type DataTypesDialog as TypesDialog } from '../../view/components/dialogs/data-types/data-types.dialog';
import { NotificationService } from './notification.service';
import { DialogService } from './dialog.service';
import { NavigationService } from './navigation.service';

/** Shows the owner of a conflicting name without squeezing feedback into the node list. */
@Injectable({ providedIn: 'root' })
export class NameConflictFeedbackService {
  private readonly notifications: NotificationService = inject(NotificationService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly navigation: NavigationService = inject(NavigationService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private notificationId: string | null = null;

  public show(error: NameConflictError, leaveEditor: () => void): void {
    const isDataType: boolean = error.conflict.kind === 'DataType';

    const location: NameConflictError['conflict']['location'] = error.conflict.location;

    this.notificationId = this.notifications.show({
      status: 'error',
      title: this.translations.translate('editor.nameConflict.title'),
      emphasis: [error.conflict.name, error.conflict.modelName],
      message: this.translations.translate(isDataType ? 'editor.nameConflict.dataType' : 'editor.nameConflict.node', {
        name: error.conflict.name,
        model: error.conflict.modelName,
      }),
      link: {
        label: error.conflict.name,
        href: `#/ws/${encodeURIComponent(location.projectId)}/${String(location.levelIndex)}${location.nodeId ? `/${encodeURIComponent(location.nodeId)}` : ''}`,
        open: async (): Promise<void> => {
          leaveEditor();
          await this.inspect(error);
        },
      },
    });
  }

  public dismiss(): void {
    if (this.notificationId) this.notifications.dismiss(this.notificationId);

    this.notificationId = null;
  }

  private async inspect(error: NameConflictError): Promise<void> {
    const navigated: boolean = await this.navigation.navigateToLocation(error.conflict.location);

    if (!navigated) throw new Error(this.translations.translate('editor.nameConflict.unavailable'));

    if (error.conflict.kind !== 'DataType') return;

    const { DataTypesDialog }: { DataTypesDialog: Type<TypesDialog> } =
      await import('../../view/components/dialogs/data-types/data-types.dialog');

    this.dialogs.open(DataTypesDialog, {
      headerKey: 'editor.dataTypes.settings',
      size: 'settings',
      inputValues: { modelId: error.conflict.modelId, typeRef: error.conflict.elementId },
    });
  }
}
