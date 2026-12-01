import { ModelRef, type Model, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';
import { expect, it } from 'vitest';

import { buildNeighbourhoodGraph, buildVisibleModelGraph, type GraphData, type GraphNode, type GraphLink } from './model-graph';

it('shows local nodes and only the base nodes the model still permits', (): void => {
  const edition: RamenModel = RamenModel.create('Edition');
  const text: Node = edition.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const note: Node = edition.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const person: Node = edition.createNode({ name: 'Person', refines: RAMEN_ELEMENT.ENTITY }).element;

  edition.hasAnnotation(text, note);
  const [ramen, model]: readonly Model[] = edition.getModels();

  if (!ramen || !model) throw new Error('Expected the RAMEN and edition levels.');

  const entity: string = ModelRef.qualify(ramen.id, RAMEN_ELEMENT.ENTITY);
  const content: string = ModelRef.qualify(ramen.id, RAMEN_ELEMENT.CONTENT);

  const graph: GraphData = buildVisibleModelGraph(model, edition.getModels(), [entity, content], new Set([entity]));

  expect(graph.nodes.map((node: GraphNode): string[] => [node.label, node.baseName, node.modelName])).toEqual([
    ['Text', 'Content', 'Edition'],
    ['Note', 'Annotation', 'Edition'],
    ['Person', 'Entity', 'Edition'],
    ['Entity', '', 'RAMEN'],
  ]);
  expect(graph.links.map((link: GraphLink): string[] => [link.label, link.source, link.target])).toEqual([
    ['HAS_ANNOTATION', text.id, note.id],
  ]);
  expect(buildNeighbourhoodGraph(graph, text.id).nodes.map((node: GraphNode): string => node.label)).toEqual(['Text', 'Note']);
  expect(buildNeighbourhoodGraph(graph, person.id)).toEqual({ nodes: [graph.nodes[2]], links: [] });
});
