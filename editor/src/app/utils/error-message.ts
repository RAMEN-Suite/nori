import { type TranslocoService } from '@jsverse/transloco';

import { OperationError } from '../models/operation-error';

/** Translates owned failures at display time and preserves details of unexpected failures. */
export function errorMessage(error: unknown, translations: Pick<TranslocoService, 'translate'>): string {
  if (error instanceof OperationError) return translations.translate(error.translationKey);

  if (typeof error === 'string') return error;

  return error instanceof Error ? error.message : translations.translate('common.notificationTitles.error');
}
