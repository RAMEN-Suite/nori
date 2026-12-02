import { type Diagnostic } from '@ramen-suite/core/model';

export type DiagnosticFormatter = (diagnostic: Diagnostic) => string;

const GUIDANCE: Readonly<Record<string, string>> = {
  ATTRIBUTE_NAME_DUPLICATE: 'duplicateProperty',
  ATTRIBUTE_NAME_SHADOWS_SUPERTYPE: 'inheritedProperty',
  ATTRIBUTE_BOUNDS_INVALID: 'propertyBounds',
  ATTRIBUTE_KEY_BOUNDS_INVALID: 'keyBounds',
  ATTRIBUTE_MULTIPLE_KEYS: 'multipleKeys',
  CLASSIFIER_NAME_INVALID: 'classifierName',
  CLASSIFIER_NAME_CASE_CONFLICT: 'nameConflict',
  CLASSIFIER_NAME_DUPLICATE: 'nameConflict',
  NODE_NAME_DUPLICATE: 'nameConflict',
  DATATYPE_NAME_DUPLICATE: 'nameConflict',
  DATATYPE_NAME_RESERVED: 'reservedType',
  RELATION_END_BOUNDS_INVALID: 'relationBounds',
  RELATION_BOUNDS_WIDENED: 'relationBounds',
  RELATION_END_TYPE_INCOMPATIBLE: 'relationTarget',
  RAMEN_ANNOTATION_TYPE_EMPTY: 'annotationType',
  RAMEN_ANNOTATION_TYPE_DUPLICATE: 'annotationType',
  RAMEN_ANNOTATION_PROPERTY_INVALID: 'annotationProperty',
  RAMEN_ANNOTATION_BOUNDS_INVALID: 'annotationBounds',
  RAMEN_ANNOTATION_RELATION_INVALID: 'annotationRule',
  ELEMENT_REFERENCE_NOT_FOUND: 'reference',
  REFERENCE_MODEL_NOT_REACHABLE: 'reference',
  INHERITANCE_CYCLE: 'inheritance',
  NODE_REFINEMENT_REQUIRED: 'inheritance',
  IMPORTED_MODEL_NOT_FOUND: 'imports',
  IMPORTED_MODEL_URI_MISMATCH: 'imports',
  IMPORTED_VERSION_MISMATCH: 'imports',
};

/** Maps stable Core codes to translated explanations, including a localised fallback. */
export function validationGuidance(code: string): string {
  return GUIDANCE[code] ?? 'other';
}
