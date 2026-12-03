import { ModelNames, ModelRef, type DataType, type DataTypeSuggestion, type Model, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, RamenModelFormat, type AnnotationShape, type RamenFile } from '@ramen-suite/core/ramen';

import { OperationError } from '../../models/operation-error';
import { availableName } from '../model-names';
import { dataTypeDefinition, type TransferDataType } from './data-types';
import { annotationDefinitions, type AnnotationDefinitions } from './definitions';
import { applyAnnotationImport } from './import';

/** Exports a regular RAMEN vocabulary, with fresh identities and no source-specific relationships. */
export function writeAnnotationFile(
  shapes: readonly AnnotationShape[],
  typeName: (reference: string) => string | undefined,
  customType: (reference: string) => DataType | undefined = (): undefined => undefined,
): RamenFile {
  const definitions: AnnotationDefinitions = annotationDefinitions(shapes, typeName, customType);
  const draft: RamenModel = RamenModel.create('Annotation vocabulary');
  const typeNames: ReadonlySet<string> = new Set(
    definitions.dataTypes.map((type: TransferDataType): string => ModelNames.foldClassifierName(type.name)),
  );
  const node: Node = draft.createNode({
    name: availableName(
      'Annotation',
      (name: string): boolean => typeNames.has(ModelNames.foldClassifierName(name)),
      ModelNames.CLASSIFIER_MAX_LENGTH,
    ),
    refines: RAMEN_ELEMENT.ANNOTATION,
  }).element;
  const names: Set<string> = new Set();

  for (const annotation of definitions.annotations) {
    if (names.has(annotation.type)) throw new OperationError('editor.shapes.transfer.invalidFile');

    names.add(annotation.type);
    applyAnnotationImport(draft, node.id, annotation, definitions.dataTypes);
  }

  return draft.export();
}

/** Core checks the file schema, ownership, references and semantics before definitions are offered for import. */
export function readAnnotationFile(input: unknown): AnnotationDefinitions {
  try {
    const draft: RamenModel = RamenModel.import(input);
    const shapes: readonly AnnotationShape[] = draft.getAnnotationShapes();
    const suggestions: readonly DataTypeSuggestion[] = draft.suggestDataTypes();
    const models: readonly Model[] = draft.getModels();

    const names: ReadonlySet<string> = new Set(shapes.map((shape: AnnotationShape): string => shape.type));

    if (!shapes.length || names.size !== shapes.length) throw new OperationError('editor.operationErrors.annotationAmbiguous');

    return annotationDefinitions(
      shapes,
      (reference: string): string | undefined => findType(reference, suggestions, draft.getModel().id)?.name,
      (reference: string): DataType | undefined =>
        customDefinition(findType(reference, suggestions, draft.getModel().id), models),
    );
  } catch {
    throw new OperationError('editor.shapes.transfer.invalidFile');
  }
}

function findType(
  reference: string,
  suggestions: readonly DataTypeSuggestion[],
  modelId: string,
): DataTypeSuggestion | undefined {
  return (
    suggestions.find((type: DataTypeSuggestion): boolean => type.ref === reference) ??
    suggestions.find((type: DataTypeSuggestion): boolean => ModelRef.matches(reference, type.modelId ?? modelId, type.dataTypeId))
  );
}

function customDefinition(suggestion: DataTypeSuggestion | undefined, models: readonly Model[]): DataType | undefined {
  const owner: Model | undefined = models.find((model: Model): boolean => model.id === suggestion?.modelId);

  return suggestion && RamenModelFormat.isDocument(owner) ? dataTypeDefinition(suggestion, models) : undefined;
}
