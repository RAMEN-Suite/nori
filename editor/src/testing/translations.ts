import { inject, Injectable, provideEnvironmentInitializer, type EnvironmentProviders } from '@angular/core';
import { of, type Observable } from 'rxjs';

import { provideTransloco, TranslocoService, type Translation, type TranslocoLoader } from '@jsverse/transloco';

import de from '../app/i18n/de.json';
import en from '../app/i18n/en.json';
import es from '../app/i18n/es.json';
import fr from '../app/i18n/fr.json';
import it from '../app/i18n/it.json';
import { Languages, type TranslationLanguage } from '../app/i18n/languages';

const CATALOGUES: Readonly<Record<TranslationLanguage, Translation>> = { en, de, es, fr, it };

@Injectable()
class TestTranslationLoader implements TranslocoLoader {
  public getTranslation(language: string): Observable<Translation> {
    return of(CATALOGUES[Languages.isSupported(language) ? language : Languages.defaultLanguage]);
  }
}

/** Provides Transloco with the English catalogue already loaded, so templates render real labels synchronously. */
export function provideEnglishTranslations(overrides: Translation = {}): EnvironmentProviders[] {
  return [
    ...provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TestTranslationLoader }),
    provideEnvironmentInitializer((): void => {
      const translations: TranslocoService = inject(TranslocoService);

      translations.setTranslation(en, 'en');
      translations.setTranslation(overrides, 'en', { merge: true });
    }),
  ];
}
