import { TestBed } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { RamenModel } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { OperationError } from '../models/operation-error';
import { errorMessage } from './error-message';
import { ProjectImportError, readProjectForEditing } from './project-import';
import de from '../i18n/de.json';
import { provideEnglishTranslations } from '../../testing/translations';

it('translates an owned failure in the active language rather than displaying its key', (): void => {
  TestBed.configureTestingModule({ providers: [provideEnglishTranslations()] });
  const translations: TranslocoService = TestBed.inject(TranslocoService);
  const error: OperationError = new OperationError('editor.operationErrors.modelMissing');

  expect(errorMessage(error, translations)).toBe('This model level is no longer available. Select another level.');

  translations.setAvailableLangs(['en', 'de']);
  translations.setTranslation(de, 'de');
  translations.setActiveLang('de');

  expect(errorMessage(error, translations)).toBe('Diese Modellebene ist nicht mehr verfügbar. Wähle eine andere Ebene.');
});

it('retains unexpected error details and gives unstructured failures a translated fallback', (): void => {
  TestBed.configureTestingModule({ providers: [provideEnglishTranslations()] });
  const translations: TranslocoService = TestBed.inject(TranslocoService);

  expect(errorMessage(new Error('Disk unavailable'), translations)).toBe('Disk unavailable');
  expect(errorMessage({ reason: 'untrusted payload' }, translations)).toBe(
    translations.translate('common.notificationTitles.error'),
  );
});

it('explains a structurally invalid import in German while retaining schema diagnostics as its cause', (): void => {
  TestBed.configureTestingModule({ providers: [provideEnglishTranslations()] });
  const translations: TranslocoService = TestBed.inject(TranslocoService);
  const file: unknown = { ...RamenModel.create('Example').export(), classifiers: null };
  let failure: unknown;

  translations.setAvailableLangs(['en', 'de']);
  translations.setTranslation(de, 'de');
  translations.setActiveLang('de');

  try {
    readProjectForEditing(file);
  } catch (error: unknown) {
    failure = error;
  }

  expect(failure).toBeInstanceOf(ProjectImportError);
  expect(errorMessage(failure, translations)).toBe('Erforderliche Modelldaten fehlen oder haben ein ungültiges Format.');
  expect(failure instanceof ProjectImportError && failure.cause).toEqual(expect.any(Array));
});
