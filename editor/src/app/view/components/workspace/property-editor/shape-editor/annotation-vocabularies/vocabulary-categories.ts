import { STANDOFF_TEI } from './standoff-tei';
import {
  type AnnotationPreset,
  type AnnotationVocabulary,
  ANNOTATION_VOCABULARIES,
  loadVocabulary,
} from './annotation-vocabularies';

export type VocabularyCategory =
  'structure' | 'editorial' | 'entities' | 'references' | 'language' | 'layout' | 'correspondence' | 'images';
export interface VocabularySource {
  readonly vocabulary: AnnotationVocabulary;
  readonly term: string;
}
export interface CategorizedAnnotation extends AnnotationPreset {
  readonly key: string;
  readonly category: VocabularyCategory;
  readonly sources: readonly VocabularySource[];
}
const EDITORIAL: ReadonlySet<string> = new Set([
  'add',
  'addSpan',
  'del',
  'delSpan',
  'subst',
  'substJoin',
  'sic',
  'corr',
  'reg',
  'orig',
  'choice',
  'abbr',
  'expan',
  'ex',
  'am',
  'supplied',
  'surplus',
  'gap',
  'unclear',
  'damage',
  'damageSpan',
  'restore',
  'retrace',
  'redo',
  'undo',
  'secl',
  'mod',
  'metamark',
  'handShift',
  'certainty',
  'precision',
  'expansion',
  'nonLinear',
  'correction',
  'deleted',
  'repeated',
  'additionLaterHand',
  'transposition',
  'commentary',
]);
const REFERENCES: ReadonlySet<string> = new Set([
  'ref',
  'ptr',
  'link',
  'linkGrp',
  'anchor',
  'bibl',
  'biblStruct',
  'biblScope',
  'listBibl',
  'cit',
  'quote',
  'q',
  'relatedItem',
  'citedRange',
  'listRelation',
  'relation',
  'literatureReference',
  'selfReference',
  'biblePassage',
]);
const ENTITIES: ReadonlySet<string> = new Set([
  'persName',
  'placeName',
  'orgName',
  'name',
  'rs',
  'term',
  'person',
  'place',
  'organisation',
  'group',
  'event',
  'object',
  'document',
  'material',
  'language',
  'concept',
  'imagery',
]);
const LAYOUT: ReadonlySet<string> = new Set([
  'pb',
  'lb',
  'cb',
  'gb',
  'milestone',
  'fw',
  'hi',
  'space',
  'graphic',
  'media',
  'binaryObject',
  'lineBreak',
  'pageBreak',
  'line',
  'emphasised',
  'highlight',
]);

export function vocabularyCategory(entry: AnnotationPreset, vocabulary: AnnotationVocabulary): VocabularyCategory {
  if (entry.sourceType.startsWith('correspAction[')) return 'correspondence';

  if (vocabulary.id === 'tei') return STANDOFF_TEI[entry.type]?.category ?? 'structure';

  if (vocabulary.id === 'cidoc' || ENTITIES.has(entry.type)) return 'entities';

  if (EDITORIAL.has(entry.type)) return 'editorial';

  if (REFERENCES.has(entry.type)) return 'references';

  if (LAYOUT.has(entry.type)) return 'layout';

  if (['table', 'row', 'cell', 'paragraph', 'head', 'list', 'listItem'].includes(entry.type)) return 'structure';

  return 'structure';
}

/** Different source names for the same annotation concept use one readable choice. */
const ANNOTATION_ALIASES: Readonly<Record<string, string>> = {
  p: 'paragraph',
  item: 'listItem',
  lb: 'lineBreak',
  persName: 'person',
  placeName: 'place',
  orgName: 'organisation',
  expan: 'expansion',
  del: 'deleted',
  hi: 'emphasised',
  commentary: 'note',
  bibl: 'literatureReference',
};

export function canonicalAnnotationType(type: string): string {
  return ANNOTATION_ALIASES[type] ?? type;
}

/** One choice per concept, preferring the explicitly named preset over an alias. */
export function combineVocabularies(
  groups: readonly { vocabulary: AnnotationVocabulary; entries: readonly AnnotationPreset[] }[],
): readonly CategorizedAnnotation[] {
  const combined: Map<string, CategorizedAnnotation> = new Map();
  const canonicalDefinitions: Set<string> = new Set();

  for (const { vocabulary, entries } of groups) {
    for (const entry of entries) {
      const type: string = canonicalAnnotationType(entry.type);
      const source: VocabularySource = { vocabulary, term: entry.sourceType };
      const previous: CategorizedAnnotation | undefined = combined.get(type);
      const preferEntry: boolean = !previous || (!canonicalDefinitions.has(type) && entry.type === type);

      if (entry.type === type) canonicalDefinitions.add(type);

      const definition: AnnotationPreset = preferEntry ? entry : (previous ?? entry);

      combined.set(type, {
        ...definition,
        type,
        key: type,
        category: previous?.category ?? vocabularyCategory(entry, vocabulary),
        sources: [...(previous?.sources ?? []), source],
      });
    }
  }

  return [...combined.values()].sort((left: CategorizedAnnotation, right: CategorizedAnnotation): number =>
    left.type.localeCompare(right.type),
  );
}

export async function loadCategorizedVocabularies(): Promise<readonly CategorizedAnnotation[]> {
  const groups: readonly { vocabulary: AnnotationVocabulary; entries: readonly AnnotationPreset[] }[] = await Promise.all(
    ANNOTATION_VOCABULARIES.map(
      async (
        vocabulary: AnnotationVocabulary,
      ): Promise<{ vocabulary: AnnotationVocabulary; entries: readonly AnnotationPreset[] }> => ({
        vocabulary,
        entries: await loadVocabulary(vocabulary.id),
      }),
    ),
  );

  return combineVocabularies(groups);
}
