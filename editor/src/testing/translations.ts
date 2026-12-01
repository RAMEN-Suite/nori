import { inject, provideEnvironmentInitializer, type EnvironmentProviders } from '@angular/core';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import en from '../app/i18n/en.json';
import { TranslationLoader } from '../app/i18n/translation-loader';

/** Provides Transloco with the English catalogue already loaded, so templates render real labels synchronously. */
export function provideEnglishTranslations(): EnvironmentProviders[] {
  return [
    ...provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader }),
    provideEnvironmentInitializer((): void => {
      inject(TranslocoService).setTranslation(en, 'en');
    }),
  ];
}
