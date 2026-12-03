import { VALIDATION_ERROR } from '@ramen-suite/core/model';
import { RAMEN_VALIDATION_ERROR } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import de from '../i18n/de.json';
import en from '../i18n/en.json';
import es from '../i18n/es.json';
import fr from '../i18n/fr.json';
import itLocale from '../i18n/it.json';
import { validationGuidance } from './validation-guidance';

interface GuidanceCopy {
  readonly guidance: Readonly<
    Record<string, { readonly title: string; readonly description: string; readonly solution: string }>
  >;
}

it('provides translated explanations for Core codes and an unknown future code in every language', (): void => {
  const locales: readonly GuidanceCopy[] = [de.validation, en.validation, es.validation, fr.validation, itLocale.validation];
  const codes: readonly string[] = [...Object.values(VALIDATION_ERROR), ...Object.values(RAMEN_VALIDATION_ERROR), 'FUTURE_CODE'];

  for (const locale of locales) {
    for (const code of codes) {
      const copy: GuidanceCopy['guidance'][string] | undefined = locale.guidance[validationGuidance(code)];

      expect(copy?.title).toBeTruthy();
      expect(copy?.description).toBeTruthy();
      expect(copy?.solution).toBeTruthy();
    }
  }
});

it('uses a translated fallback rather than requiring an English Core message', (): void => {
  expect(validationGuidance('ATTRIBUTE_NAME_DUPLICATE')).toBe('duplicateProperty');
  expect(validationGuidance('DATATYPE_LITERAL_NAME_DUPLICATE')).toBe('allowedValues');
  expect(validationGuidance('IMPORT_CYCLE')).toBe('imports');
  expect(validationGuidance('FUTURE_CODE')).toBe('other');
  expect(de.validation.guidance.other.description).not.toBe(en.validation.guidance.other.description);
});
