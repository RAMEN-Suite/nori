import { inject, Injectable } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';
import { DiagnosticPath, type Diagnostic, type Model } from '@ramen-suite/core/model';
import { RamenModelFormat, type AnnotationShape } from '@ramen-suite/core/ramen';

import { FieldValidationError } from '../../../models/field-validation-error';
import { validationGuidance } from '../../../utils/validation-guidance';

const CLASSIFIER_NAME_MESSAGES: Readonly<Record<string, string>> = {
  CLASSIFIER_NAME_INVALID: 'editor.classifierNameInvalid',
  CLASSIFIER_NAME_DUPLICATE: 'editor.classifierNameTaken',
  NODE_NAME_DUPLICATE: 'editor.classifierNameTaken',
  DATATYPE_NAME_DUPLICATE: 'editor.classifierNameTaken',
  DATATYPE_NAME_RESERVED: 'editor.dataTypes.nameReserved',
};

/** Presents Core diagnostics as translated field errors for rejected commands. */
@Injectable({ providedIn: 'root' })
export class WorkspaceValidationService {
  private readonly translations: TranslocoService = inject(TranslocoService);

  public validationError(issue: Diagnostic, models: readonly Model[]): Error {
    if (issue.code === 'RAMEN_ANNOTATION_BOUNDS_INVALID') {
      const shape: AnnotationShape | undefined = this.findAnnotationForRelationshipDiagnostic(issue, models);

      if (shape) {
        return new FieldValidationError(
          'maximum',
          this.translations.translate('editor.annotationRelationshipLimitsConflict', { name: shape.type }),
        );
      }
    }

    const messageKeys: Record<string, string> = {
      RAMEN_ANNOTATION_TYPE_DUPLICATE: 'editor.shapes.nameTaken',
      ...CLASSIFIER_NAME_MESSAGES,
      ATTRIBUTE_NAME_DUPLICATE: 'editor.propertyNameTaken',
      ATTRIBUTE_NAME_SHADOWS_SUPERTYPE: 'editor.propertyNameTaken',
      ATTRIBUTE_MULTIPLE_KEYS: 'editor.propertyMultipleKeys',
      ATTRIBUTE_BOUNDS_INVALID: 'editor.propertyInvalidBounds',
      ATTRIBUTE_KEY_BOUNDS_INVALID: 'editor.propertyKeyBounds',
    };
    const key: string = messageKeys[issue.code] ?? 'editor.propertyChangeInvalid';
    const message: string = this.translations.translate(key, { reason: this.validationReason(issue.code) });
    const fields: Record<string, string> = {
      RAMEN_ANNOTATION_TYPE_EMPTY: 'name',
      RAMEN_ANNOTATION_TYPE_DUPLICATE: 'name',
      NODE_NAME_DUPLICATE: 'name',
      CLASSIFIER_NAME_INVALID: 'name',
      CLASSIFIER_NAME_DUPLICATE: 'name',
      DATATYPE_NAME_DUPLICATE: 'name',
      DATATYPE_NAME_RESERVED: 'name',
      ATTRIBUTE_NAME_DUPLICATE: 'name',
      ATTRIBUTE_NAME_SHADOWS_SUPERTYPE: 'name',
      ATTRIBUTE_MULTIPLE_KEYS: 'key',
      ATTRIBUTE_KEY_BOUNDS_INVALID: 'key',
      ATTRIBUTE_BOUNDS_INVALID: 'maximum',
      RAMEN_ANNOTATION_BOUNDS_INVALID: 'maximum',
      RAMEN_ANNOTATION_RELATION_INVALID: 'relations',
    };
    const field: string | undefined = fields[issue.code];

    return field ? new FieldValidationError(field, message) : new Error(message);
  }

  public validationReason(code: string): string {
    return this.translations.translate(`validation.guidance.${validationGuidance(code)}.description`);
  }

  private findAnnotationForRelationshipDiagnostic(
    { ref, path }: Diagnostic,
    models: readonly Model[],
  ): AnnotationShape | undefined {
    if (!ref) return undefined;

    const model: Model | undefined = models.find(
      (entry: Model): boolean =>
        DiagnosticPath.root()
          .property('models')
          .property(entry.id)
          .property('annotations')
          .property(ref)
          .property('relations')
          .toString() === path,
    );

    return RamenModelFormat.isDocument(model)
      ? model.annotations.find((entry: AnnotationShape): boolean => entry.id === ref)
      : undefined;
  }
}
