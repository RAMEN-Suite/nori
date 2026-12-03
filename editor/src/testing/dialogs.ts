import { type ValueProvider } from '@angular/core';

import { CONFIRMATION_DIALOG } from '../app/services/interaction/dialog.service';
import { ConfirmationDialog } from '../app/view/components/dialogs/confirmation/confirmation.dialog';

/** Uses the same confirmation component registration as the application bootstrap. */
export function provideTestConfirmation(): ValueProvider {
  return { provide: CONFIRMATION_DIALOG, useValue: ConfirmationDialog };
}
