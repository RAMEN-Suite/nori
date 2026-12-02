/** Annotation view restored when returning to an editor history entry. */
export interface AnnotationSourceSelection {
  readonly shapeId: string;
  readonly modelId: string;
  readonly property: { readonly id: string; readonly modelId: string } | null;
}
