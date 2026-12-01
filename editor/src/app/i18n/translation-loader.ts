import { Injectable } from '@angular/core';
import { type Observable, of } from 'rxjs';
import { type Translation, type TranslocoLoader } from '@jsverse/transloco';
import { Languages } from './languages';

/** Loads bundled translations for supported application languages. */
@Injectable({ providedIn: 'root' })
export class TranslationLoader implements TranslocoLoader {
  public getTranslation(language: string): Observable<Translation> {
    return of(Languages.translations[Languages.isSupported(language) ? language : Languages.defaultLanguage]);
  }
}
