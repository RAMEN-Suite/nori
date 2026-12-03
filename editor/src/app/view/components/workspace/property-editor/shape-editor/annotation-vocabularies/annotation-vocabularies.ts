import { type Bounds, type Constraint, type TypeRef } from '@ramen-suite/core/model';

import { Languages, type TranslationLanguage } from '../../../../../../i18n/languages';

export type VocabularyId = 'nori' | 'tei' | 'atag' | 'cidoc';
export type VocabularyCategory =
  'structure' | 'correspondence' | 'editorial' | 'layout' | 'entities' | 'references' | 'language' | 'images';
export type LocalizedText = Readonly<Partial<Record<TranslationLanguage, string>>>;
export interface VocabularyProperty {
  readonly name: string;
  readonly typeId: TypeRef;
  readonly bounds: Bounds;
  readonly options?: readonly string[];
  readonly constraints?: readonly Constraint[];
  readonly descriptions?: LocalizedText;
}
/** A term in another vocabulary that means the same thing. */
export interface VocabularySource {
  readonly vocabulary: Exclude<VocabularyId, 'nori'>;
  readonly term: string;
}
/** One annotation type of the Nori vocabulary, with its equivalents elsewhere. */
export interface VocabularyTerm {
  readonly type: string;
  readonly category: VocabularyCategory;
  readonly descriptions: LocalizedText;
  readonly properties: readonly VocabularyProperty[];
  readonly sources: readonly VocabularySource[];
}
export interface VocabularyReference {
  readonly name: string;
  readonly version: string;
  readonly sourceUrl: string;
}

export const VOCABULARY_REFERENCES: Readonly<Record<VocabularyId, VocabularyReference>> = {
  nori: { name: 'Nori', version: '1.0.0', sourceUrl: 'https://github.com/RAMEN-Suite/nori' },
  tei: { name: 'TEI', version: '4.12.0', sourceUrl: 'https://www.tei-c.org/Vault/P5/4.12.0/' },
  atag: {
    name: 'ATAG',
    version: 'Hildegard',
    sourceUrl:
      'https://github.com/THM-Graphs/atag-editor/blob/ab1a3775a91d6188831514f1c00020271c4c1d40/guidelines.hildegard.json',
  },
  cidoc: { name: 'CIDOC CRM', version: '7.1.3', sourceUrl: 'https://cidoc-crm.org/html/cidoc_crm_v7.1.3.html' },
};

/** Returns the text in the given language, falling back to English. */
export function localizedText(text: LocalizedText | undefined, language: string): string {
  return text?.[Languages.isSupported(language) ? language : 'en'] ?? text?.en ?? '';
}
