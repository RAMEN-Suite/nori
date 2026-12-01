import { type Translation } from '@jsverse/transloco';

import german from './de.json';
import english from './en.json';
import spanish from './es.json';
import french from './fr.json';
import italian from './it.json';

export type TranslationLanguage = 'de' | 'en' | 'es' | 'fr' | 'it';
export type AppLanguage = 'system' | TranslationLanguage;

export class Languages {
  public static readonly translations: Readonly<Record<TranslationLanguage, Translation>> = {
    de: german,
    en: english,
    es: spanish,
    fr: french,
    it: italian,
  };
  public static readonly defaultLanguage: TranslationLanguage = 'en';
  public static readonly supported: readonly TranslationLanguage[] = Object.keys(Languages.translations).filter(
    Languages.isSupported,
  );
  public static readonly options: readonly AppLanguage[] = ['system', ...Languages.supported];

  public static isSupported(language: string): language is TranslationLanguage {
    return Object.hasOwn(Languages.translations, language);
  }

  public static resolve(preferredLanguages: readonly string[]): TranslationLanguage {
    for (const preferred of preferredLanguages) {
      const normalised: string = preferred.toLowerCase();
      const exact: TranslationLanguage | undefined = Languages.supported.find(
        (language: TranslationLanguage): boolean => language.toLowerCase() === normalised,
      );

      if (exact) return exact;

      const base: string = normalised.split('-')[0] ?? normalised;
      const match: TranslationLanguage | undefined = Languages.supported.find(
        (language: TranslationLanguage): boolean => language.toLowerCase() === base,
      );

      if (match) return match;
    }

    return Languages.defaultLanguage;
  }
}
