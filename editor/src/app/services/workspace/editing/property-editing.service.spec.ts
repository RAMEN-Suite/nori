import { signal, type Provider, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { TranslocoService } from '@jsverse/transloco';
import { type Model, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';
import { beforeEach, expect, it, vi } from 'vitest';

import { type WorkspaceLocation } from '../../../models/workspace-location';
import { ApplicationState } from '../../../states/application.state';
import { DialogService } from '../../interaction/dialog.service';
import { NavigationService } from '../../interaction/navigation.service';
import { ProjectService } from '../../projects/project.service';
import { WorkspaceService } from '../workspace.service';
import { PropertyEditingService } from './property-editing.service';

let model: Model;
let nodes: readonly Node[];
let url: string;
const currentNode: WritableSignal<Node | null> = signal(null);
const nodeId: WritableSignal<string | null> = signal(null);

function selectNode(id: string | undefined): boolean {
  const node: Node | undefined = nodes.find((item: Node): boolean => item.id === id);

  if (!node) return false;

  currentNode.set(node);
  nodeId.set(node.id);
  url = `/ws/project/1/${node.id}`;

  return true;
}

function providers(): Provider[] {
  return [
    { provide: TranslocoService, useValue: { translate: (key: string): string => key } },
    {
      provide: WorkspaceService,
      useValue: {
        context: (): { projectId: string; modelId: string } => ({ projectId: 'project', modelId: model.id }),
        store: { currentNodeId: nodeId, currentModel: (): Model => model },
        queries: { currentNode, currentNodeChain: (): never[] => [], nodeOwner: (): { gmodel: Model } => ({ gmodel: model }) },
      },
    },
    {
      provide: Router,
      useValue: {
        get url(): string {
          return url;
        },
      },
    },
    {
      provide: NavigationService,
      useValue: {
        navigateToLocation: (location: WorkspaceLocation): Promise<boolean> => {
          if (!location.relationId) return Promise.resolve(selectNode(location.nodeId));

          currentNode.set(null);
          nodeId.set(null);
          url = `/ws/project/1/relation/${location.relationId}`;

          return Promise.resolve(true);
        },
        navigateToUrl: (target: string): Promise<boolean> => Promise.resolve(selectNode(target.split('/').at(-1))),
      },
    },
    { provide: ApplicationState, useValue: { isMotionEnabled: (): boolean => false } },
    { provide: DialogService, useValue: { isPending: signal(false), error: signal(null) } },
    { provide: ProjectService, useValue: { reportError: vi.fn() } },
  ];
}

beforeEach((): void => {
  const draft: RamenModel = RamenModel.create('Node history');

  nodes = ['First', 'Second'].map((name: string): Node => draft.createNode({ name, refines: RAMEN_ELEMENT.ENTITY }).element);
  model = draft.getModel();
  selectNode(nodes[0]?.id);
  TestBed.configureTestingModule({ providers: providers() });
});

it('changes properties and sections within one node without adding back or forward entries', async (): Promise<void> => {
  const editing: PropertyEditingService = TestBed.inject(PropertyEditingService);

  editing.open('first-property');
  editing.setSection('relationships');
  const location: WorkspaceLocation = { projectId: 'project', levelIndex: 1, nodeId: nodes[0]?.id };

  await editing.inspect(location, 'second-property');
  editing.setSection('properties');

  expect(editing.current()?.attributeId).toBe('second-property');
  expect(editing.previous()).toBeNull();
  expect(editing.next()).toBeNull();
  expect(await editing.back()).toBe(false);
});

it('keeps node-only history and forward navigation while changing the current node view', async (): Promise<void> => {
  const editing: PropertyEditingService = TestBed.inject(PropertyEditingService);

  editing.open('original-property');
  await editing.inspect({ projectId: 'project', levelIndex: 1, nodeId: nodes[1]?.id }, 'second-property');

  expect(editing.previous()?.name).toBe('First');

  await editing.inspect({ projectId: 'project', levelIndex: 1, nodeId: nodes[1]?.id }, 'another-property');

  expect(editing.previous()?.name).toBe('First');
  expect(await editing.back()).toBe(true);
  expect(editing.current()?.attributeId).toBe('original-property');
  expect(editing.previous()).toBeNull();
  expect(editing.next()?.name).toBe('Second');

  await editing.inspect({ projectId: 'project', levelIndex: 1, nodeId: nodes[0]?.id }, 'changed-view');

  expect(editing.previous()).toBeNull();
  expect(editing.next()?.name).toBe('Second');
  expect(await editing.forward()).toBe(true);
  expect(editing.current()?.nodeId).toBe(nodes[1]?.id);
  expect(editing.current()?.attributeId).toBe('another-property');
});

it.each([0, 1])('keeps relationship inspection in the node editor for target node %s', async (index: number): Promise<void> => {
  const editing: PropertyEditingService = TestBed.inject(PropertyEditingService);
  const target: Node | undefined = nodes[index];

  if (!target) throw new Error('Missing target node.');

  editing.open('original-property');
  const inspected: boolean = await editing.inspect({
    projectId: 'project',
    levelIndex: 1,
    nodeId: target.id,
    relationId: 'relationship',
  });

  expect(inspected).toBe(true);
  expect(editing.isOpen()).toBe(true);
  expect(editing.current()?.nodeId).toBe(target.id);
  expect(url).toBe(`/ws/project/1/${target.id}`);
  expect(editing.previous()?.name ?? null).toBe(index === 0 ? null : 'First');
});

it('keeps separate annotation selections for repeated visits and clears them on close', async (): Promise<void> => {
  const editing: PropertyEditingService = TestBed.inject(PropertyEditingService);
  const first: WorkspaceLocation = { projectId: 'project', levelIndex: 1, nodeId: nodes[0]?.id };
  const second: WorkspaceLocation = { projectId: 'project', levelIndex: 1, nodeId: nodes[1]?.id };

  editing.open();
  editing.rememberAnnotation({ modelId: model.id, shapeId: 'paragraph', property: null });
  await editing.inspect(second);

  expect(editing.current()?.annotation).toBeNull();
  editing.rememberAnnotation({ modelId: model.id, shapeId: 'person', property: null });
  await editing.inspect(first);
  editing.rememberAnnotation({ modelId: model.id, shapeId: 'sent', property: null });
  await editing.inspect(second);

  expect(await editing.back()).toBe(true);
  expect(editing.current()).toMatchObject({ annotation: { shapeId: 'sent' } });
  expect(await editing.back()).toBe(true);
  expect(editing.current()).toMatchObject({ annotation: { shapeId: 'person' } });
  expect(await editing.back()).toBe(true);
  expect(editing.current()).toMatchObject({ annotation: { shapeId: 'paragraph' } });
  expect(await editing.forward()).toBe(true);
  expect(editing.current()).toMatchObject({ annotation: { shapeId: 'person' } });
  expect(await editing.forward()).toBe(true);
  expect(editing.current()).toMatchObject({ annotation: { shapeId: 'sent' } });
  editing.close();
  editing.open();

  expect(editing.current()?.annotation).toBeNull();
  expect(editing.previous()).toBeNull();
});
