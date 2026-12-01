import { ModelFactory, type AttributeInput, type Constraint } from '@ramen-suite/core/model';
import { type AnnotationShapeInput } from '@ramen-suite/core/ramen';

import { localizedText, type VocabularyProperty, type VocabularyId } from './annotation-vocabularies';
import { type CategorizedAnnotation, type VocabularySource } from './vocabulary-categories';

/** Use the same field and source definitions for vocabulary imports. */
export function annotationPresetInput(
  nodeId: string,
  annotation: CategorizedAnnotation,
  language: string,
  isShared: (name: string) => boolean,
): AnnotationShapeInput {
  const sources: readonly Record<string, string>[] = annotation.sources.map(
    ({ vocabulary, term }: VocabularySource): { id: VocabularyId; version: string; term: string; source: string } => ({
      id: vocabulary.id,
      version: vocabulary.version,
      term,
      source: vocabulary.sourceUrl,
    }),
  );
  const properties: AttributeInput[] = annotation.properties
    .filter((property: VocabularyProperty): boolean => !isShared(property.name))
    .map((property: VocabularyProperty): AttributeInput => ({
      name: property.name,
      typeId: property.typeId,
      bounds: property.bounds,
      constraints: property.constraints?.map((rule: Constraint): Constraint => ({
        ...rule,
        id: ModelFactory.createIdentifier(),
      })),
      description: localizedText(property.descriptions, language),
    }));

  return {
    nodeId,
    type: annotation.type,
    description: localizedText(annotation.descriptions, language),
    properties,
    ext: { vocabulary: sources[0], vocabularies: sources },
  };
}
