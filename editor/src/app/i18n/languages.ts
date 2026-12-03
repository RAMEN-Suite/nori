export type TranslationLanguage = 'de' | 'en' | 'es' | 'fr' | 'it';
export type AppLanguage = 'system' | TranslationLanguage;

export class Languages {
  public static readonly defaultLanguage: TranslationLanguage = 'en';
  public static readonly supported: readonly TranslationLanguage[] = ['de', 'en', 'es', 'fr', 'it'];
  public static readonly options: readonly AppLanguage[] = ['system', ...Languages.supported];

  public static isSupported(language: string): language is TranslationLanguage {
    return Languages.supported.some((supported: TranslationLanguage): boolean => supported === language);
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
