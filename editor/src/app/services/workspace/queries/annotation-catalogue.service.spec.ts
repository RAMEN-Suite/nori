import { TestBed } from '@angular/core/testing';

import { ModelRef, type Model, type Node, type Relation } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModelFormat, type AnnotationShape } from '@ramen-suite/core/ramen';
import { beforeEach, expect, it } from 'vitest';

import { createTestWorkspace } from '../../../../testing/workspace';
import { WorkspaceService } from '../workspace.service';
import { AnnotationCatalogueService } from './annotation-catalogue.service';

let workspace: WorkspaceService;
let source: Node;
let child: Node;
let inherited: AnnotationShape;

beforeEach((): void => {
  createTestWorkspace();
  workspace = TestBed.inject(WorkspaceService);
  source = workspace.store.getDraft().createNode({ name: 'SourceAnnotation', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  child = workspace.store.getDraft().createNode({ name: 'SpecificAnnotation', refines: source }).element;
  inherited = workspace.store.getDraft().createAnnotationShape({ node: source, type: 'zeta', relations: [] }).element;
  workspace.store.getDraft().createAnnotationShape({ node: child, type: 'Alpha', relations: [] });
  workspace.store.notifyChange();
  workspace.store.setCurrentNodeId(child.id);
});

it('lists inherited and local definitions alphabetically within their model group', (): void => {
  const catalogue: AnnotationCatalogueService = TestBed.inject(AnnotationCatalogueService);

  expect(workspace.queries.validation()?.valid).toBe(true);
  expect(catalogue.entries().map((entry: { shape: AnnotationShape }): string => entry.shape.type)).toEqual(['Alpha', 'zeta']);
  expect(catalogue.groups(catalogue.entries())).toMatchObject([
    { modelId: workspace.store.currentModel()?.id, entries: [{ shape: { type: 'Alpha' } }, { shape: { type: 'zeta' } }] },
  ]);
});

it('keeps invalid definitions available for repair and retains the current empty group', (): void => {
  const models: readonly Model[] = workspace.store.getModels().map((model: Model): Model => {
    const copy: Model = structuredClone(model);

    if (RamenModelFormat.isDocument(copy))
      copy.annotations = copy.annotations.map((shape: AnnotationShape): AnnotationShape =>
        shape.id === inherited.id ? { ...shape, type: '' } : shape,
      );

    return copy;
  });

  workspace.store.restoreModels(models);
  const catalogue: AnnotationCatalogueService = TestBed.inject(AnnotationCatalogueService);

  expect(workspace.queries.validation()?.valid).toBe(false);
  expect(catalogue.entries().some((entry: { shape: AnnotationShape }): boolean => entry.shape.id === inherited.id)).toBe(true);
  expect(catalogue.groups([])).toMatchObject([{ modelId: workspace.store.currentModel()?.id, entries: [] }]);
});

it('resolves model-qualified rule relations and drops references that no longer exist', (): void => {
  const target: Node = workspace.store.getDraft().createNode({ name: 'Person', refines: RAMEN_ELEMENT.ENTITY }).element;
  const relation: Relation = workspace.store.getDraft().refersTo(source, target).element;
  const modelId: string = workspace.store.getDraft().getModel().id;
  const catalogue: AnnotationCatalogueService = TestBed.inject(AnnotationCatalogueService);
  const result: readonly Relation[] = catalogue.ruleRelations(modelId, {
    direction: 'outgoing',
    relationIds: [relation.id, 'missing'],
    bounds: { lowerBound: 0, upperBound: -1 },
  });

  expect(result).toHaveLength(1);
  expect(result[0]?.id).toBe(ModelRef.qualify(modelId, relation.id));
  expect(result[0]?.from.nodeId).toBe(ModelRef.qualify(modelId, source.id));
  expect(result[0]?.to.nodeId).toBe(ModelRef.qualify(modelId, target.id));
});
