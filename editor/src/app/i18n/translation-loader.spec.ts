import { type Translation } from '@jsverse/transloco';
import { expect, it } from 'vitest';

import { Languages, type TranslationLanguage } from './languages';
import { TranslationLoader } from './translation-loader';

it.each(Languages.supported)(
  'loads the %s catalogue with usable editor labels',
  async (language: TranslationLanguage): Promise<void> => {
    const catalogue: Translation = await new TranslationLoader().getTranslation(language);

    expect(catalogue['editor']).toHaveProperty('createLevel');
    expect(catalogue['common']).toHaveProperty('cancel');
  },
);

it('falls back to English for an unsupported language', async (): Promise<void> => {
  const loader: TranslationLoader = new TranslationLoader();
  const fallback: Translation = await loader.getTranslation('unknown');

  expect(fallback).toEqual(await loader.getTranslation('en'));
});
