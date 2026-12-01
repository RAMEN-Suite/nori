import { TestBed, type ComponentFixture } from '@angular/core/testing';

import type { Node } from '@ramen-suite/core/model';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { stubResizeObserver } from '../../../../../testing/dom';
import { provideEnglishTranslations } from '../../../../../testing/translations';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';
import { NodeEditDialog } from './node-edit.dialog';

const update: ReturnType<typeof vi.fn<(id: string, patch: unknown) => Promise<void>>> = vi.fn();
const node: Node = { id: 'node', kind: 'Node', name: 'Letter', attributes: [], superTypes: [] };

beforeEach((): void => {
  stubResizeObserver();
  update.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      provideEnglishTranslations(),
      { provide: DialogService, useValue: { current: (): null => null, error: { set: vi.fn() } } },
      { provide: ProjectService, useValue: { reportError: vi.fn() } },
      {
        provide: WorkspaceService,
        useValue: {
          context: (): object => ({ projectId: 'project', modelId: 'model' }),
          isCurrent: (): boolean => true,
          queries: { currentNodes: (): readonly Node[] => [node] },
          actions: { updateNode: update },
        },
      },
    ],
  });
});

afterEach((): void => {
  vi.unstubAllGlobals();
});

async function create(): Promise<ComponentFixture<NodeEditDialog>> {
  const fixture: ComponentFixture<NodeEditDialog> = TestBed.createComponent(NodeEditDialog);

  fixture.componentRef.setInput('node', node);
  fixture.componentRef.setInput('reference', node.id);
  fixture.componentRef.setInput('editable', true);
  await fixture.whenStable();

  return fixture;
}

function change(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

it('saves forty supplementary letters and rejects forty-one with a field error', async (): Promise<void> => {
  const fixture: ComponentFixture<NodeEditDialog> = await create();
  const input: HTMLInputElement | null = (fixture.nativeElement as HTMLElement).querySelector('input[name=nodeName]');

  if (!input) throw new Error('Missing node name');

  expect(input.hasAttribute('maxlength')).toBe(false);

  const name: string = '𐐀'.repeat(40);

  expect(name.length).toBe(80);

  change(input, name);
  await fixture.whenStable();

  expect(update).toHaveBeenCalledExactlyOnceWith(node.id, { name, description: '' });

  change(input, name + 'a');
  await fixture.whenStable();

  expect(update).toHaveBeenCalledOnce();
  expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('1–40');
});
