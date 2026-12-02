import { type WorkspaceLocation } from './workspace-location';
import { FieldValidationError } from './field-validation-error';

export interface NameConflict {
  readonly kind: 'Node' | 'DataType';
  readonly name: string;
  readonly modelName: string;
  readonly modelId: string;
  readonly elementId: string;
  readonly location: WorkspaceLocation;
}

/** A rejected classifier name with the existing declaration available for inspection. */
export class NameConflictError extends FieldValidationError {
  public constructor(
    message: string,
    public readonly conflict: NameConflict,
  ) {
    super('name', message);
    this.name = 'NameConflictError';
  }
}
