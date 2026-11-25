export interface WorkspaceLocation {
  readonly projectId: string;
  readonly levelIndex: number;
  readonly nodeId?: string;
  readonly relationId?: string;
  readonly attributeId?: string;
  readonly shapeId?: string;
}
