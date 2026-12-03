import { Injectable } from '@angular/core';

import { type Translation, type TranslocoLoader } from '@jsverse/transloco';

import { Languages, type TranslationLanguage } from './languages';

const CATALOGUES: Readonly<Record<TranslationLanguage, () => Promise<Translation>>> = {
  de: async (): Promise<Translation> => (await import('./de.json')).default,
  en: async (): Promise<Translation> => (await import('./en.json')).default,
  es: async (): Promise<Translation> => (await import('./es.json')).default,
  fr: async (): Promise<Translation> => (await import('./fr.json')).default,
  it: async (): Promise<Translation> => (await import('./it.json')).default,
};

/** Loads only the requested catalogue; each language remains a separate build chunk. */
@Injectable({ providedIn: 'root' })
export class TranslationLoader implements TranslocoLoader {
  public getTranslation(language: string): Promise<Translation> {
    return CATALOGUES[Languages.isSupported(language) ? language : Languages.defaultLanguage]();
  }
}
