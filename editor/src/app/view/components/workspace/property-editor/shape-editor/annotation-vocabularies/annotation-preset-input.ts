import { ModelFactory, type AttributeInput, type Constraint } from '@ramen-suite/core/model';
import { type AnnotationShapeInput } from '@ramen-suite/core/ramen';

import {
  localizedText,
  VOCABULARY_REFERENCES,
  type VocabularyId,
  type VocabularyProperty,
  type VocabularySource,
  type VocabularyTerm,
} from './annotation-vocabularies';

interface SourceMetadata {
  readonly id: VocabularyId;
  readonly version: string;
  readonly term: string;
  readonly source: string;
}

function sourceMetadata(id: VocabularyId, term: string): SourceMetadata {
  const reference: (typeof VOCABULARY_REFERENCES)[VocabularyId] = VOCABULARY_REFERENCES[id];

  return { id, version: reference.version, term, source: reference.sourceUrl };
}

/** Creates an annotation type from the vocabulary and records its equivalents in other vocabularies. */
export function annotationPresetInput(
  nodeId: string,
  annotation: VocabularyTerm,
  language: string,
  isShared: (name: string) => boolean,
): AnnotationShapeInput {
  const own: SourceMetadata = sourceMetadata('nori', annotation.type);
  const sources: readonly SourceMetadata[] = annotation.sources.map(({ vocabulary, term }: VocabularySource): SourceMetadata =>
    sourceMetadata(vocabulary, term),
  );
  const properties: AttributeInput[] = annotation.properties
    .filter((property: VocabularyProperty): boolean => !isShared(property.name))
    .map((property: VocabularyProperty): AttributeInput => ({
      name: property.name,
      typeId: property.typeId,
      bounds: structuredClone(property.bounds),
      constraints: property.constraints?.map((rule: Constraint): Constraint => ({
        ...structuredClone(rule),
        id: ModelFactory.createIdentifier(),
      })),
      description: localizedText(property.descriptions, language),
    }));

  return {
    nodeId,
    type: annotation.type,
    description: localizedText(annotation.descriptions, language),
    properties,
    ext: { vocabulary: own, vocabularies: [own, ...sources] },
  };
}
