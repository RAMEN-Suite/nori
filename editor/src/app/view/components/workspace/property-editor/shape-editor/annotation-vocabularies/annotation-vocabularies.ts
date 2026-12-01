import { type Bounds, type BuiltinType, type Constraint, type TypeRef } from '@ramen-suite/core/model';

import { Languages, type TranslationLanguage } from '../../../../../../i18n/languages';

import { STANDOFF_TEI } from './standoff-tei';
import { ATAG_PRESETS, CIDOC_PRESETS, CORRESPONDENCE_PRESETS, editorialTeiProperties } from './annotation-vocabulary-presets';

export type VocabularyId = 'tei' | 'atag' | 'cidoc';
export type LocalizedText = Readonly<Partial<Record<TranslationLanguage, string>>>;
export interface VocabularyProperty {
  readonly name: string;
  readonly typeId: TypeRef;
  readonly bounds: Bounds;
  readonly options?: readonly string[];
  readonly constraints?: readonly Constraint[];
  readonly descriptions?: LocalizedText;
}
export interface AnnotationPreset {
  readonly type: string;
  readonly sourceType: string;
  readonly module?: string;
  readonly descriptions: LocalizedText;
  readonly properties: readonly VocabularyProperty[];
}
export interface AnnotationVocabulary {
  readonly id: VocabularyId;
  readonly category: 'text' | 'entities';
  readonly version: string;
  readonly sourceUrl: string;
  readonly nameKey: string;
  readonly hintKey: string;
}
interface Catalog {
  readonly attributes: Readonly<
    Record<
      string,
      {
        name: string;
        typeId: BuiltinType;
        bounds: { lowerBound: number; upperBound: number };
        descriptions: LocalizedText;
      }
    >
  >;
  readonly entries: readonly {
    type: string;
    module?: string;
    descriptions: LocalizedText;
    properties: readonly string[];
    relationships?: readonly { name: string; targets: readonly string[] }[];
  }[];
}

export const ANNOTATION_VOCABULARIES: readonly AnnotationVocabulary[] = [
  {
    id: 'tei',
    category: 'text',
    version: '4.12.0',
    sourceUrl: 'https://www.tei-c.org/Vault/P5/4.12.0/',
    nameKey: 'editor.shapes.vocabularies.tei',
    hintKey: 'editor.shapes.vocabularies.teiCatalogHint',
  },
  {
    id: 'atag',
    category: 'text',
    version: 'Hildegard',
    sourceUrl:
      'https://github.com/THM-Graphs/atag-editor/blob/ab1a3775a91d6188831514f1c00020271c4c1d40/guidelines.hildegard.json',
    nameKey: 'editor.shapes.vocabularies.atag',
    hintKey: 'editor.shapes.vocabularies.atagHint',
  },
  {
    id: 'cidoc',
    category: 'entities',
    version: '7.1.3',
    sourceUrl: 'https://cidoc-crm.org/html/cidoc_crm_v7.1.3.html',
    nameKey: 'editor.shapes.vocabularies.cidoc',
    hintKey: 'editor.shapes.vocabularies.cidocHint',
  },
];

/** Bundled catalogs remain offline; only selected editorial fields become properties. */
export async function loadVocabulary(id: VocabularyId): Promise<readonly AnnotationPreset[]> {
  if (id === 'atag') return ATAG_PRESETS;

  if (id === 'cidoc') return CIDOC_PRESETS;

  const catalog: Catalog = (await import('./catalogs/tei-p5.json')).default as Catalog;
  const entries: readonly AnnotationPreset[] = catalog.entries
    .filter(
      (entry: {
        type: string;
        module?: string;
        descriptions: LocalizedText;
        properties: readonly string[];
        relationships?: readonly { name: string; targets: readonly string[] }[];
      }): boolean => Object.hasOwn(STANDOFF_TEI, entry.type),
    )
    .map(
      (entry: {
        type: string;
        module?: string;
        descriptions: LocalizedText;
        properties: readonly string[];
        relationships?: readonly { name: string; targets: readonly string[] }[];
      }): AnnotationPreset => {
        const properties: VocabularyProperty[] = entry.properties.map((key: string): VocabularyProperty => {
          const property: VocabularyProperty | undefined = catalog.attributes[key];

          if (!property) throw new Error('Missing vocabulary property: ' + key);

          return property;
        });

        return {
          type: entry.type,
          sourceType: entry.type,
          module: entry.module,
          descriptions: STANDOFF_TEI[entry.type]?.descriptions ?? {},
          properties: editorialTeiProperties(entry.type, properties),
        };
      },
    );

  return [...entries, ...CORRESPONDENCE_PRESETS];
}

export function localizedText(text: LocalizedText | undefined, language: string): string {
  return text?.[Languages.isSupported(language) ? language : 'en'] ?? text?.en ?? '';
}
