import { ModelFactory, type AttributeInput } from '@ramen-suite/core/model';
import { type AnnotationShapeInput } from '@ramen-suite/core/ramen';
import { localizedText } from './annotation-vocabularies';
import { type CategorizedAnnotation } from './vocabulary-categories';

/** Use the same field and source definitions for vocabulary imports. */
export function annotationPresetInput(
  nodeId: string,
  annotation: CategorizedAnnotation,
  language: string,
  isShared: (name: string) => boolean,
): AnnotationShapeInput {
  const sources: readonly Record<string, string>[] = annotation.sources.map(({ vocabulary, term }) => ({
    id: vocabulary.id,
    version: vocabulary.version,
    term,
    source: vocabulary.sourceUrl,
  }));
  const properties: AttributeInput[] = annotation.properties
    .filter((property) => !isShared(property.name))
    .map((property) => ({
      name: property.name,
      typeId: property.typeId,
      bounds: property.bounds,
      constraints: property.constraints?.map((rule) => ({ ...rule, id: ModelFactory.createIdentifier() })),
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
