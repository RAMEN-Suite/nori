import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type AnnotationShapeInput } from '@ramen-suite/core/ramen';
import { expect, it, vi } from 'vitest';

import { stubResizeObserver } from '../../../../../../../testing/dom';
import { provideEnglishTranslations } from '../../../../../../../testing/translations';
import { WorkspaceService } from '../../../../../../services/workspace/workspace.service';
import { type InheritedAttribute } from '../../../../../../models/workspace-details';
import { AnnotationVocabulariesComponent } from './annotation-vocabularies.component';

function configure(model: RamenModel, node: Node, add: (inputs: readonly AnnotationShapeInput[]) => Promise<void>): void {
  TestBed.configureTestingModule({
    providers: [
      provideEnglishTranslations(),
      {
        provide: WorkspaceService,
        useValue: {
          store: {
            models: (): ReturnType<RamenModel['getModels']> => model.getModels(),
            currentModel: (): ReturnType<RamenModel['getModel']> => model.getModel(),
            getDraft: (): RamenModel => model,
            currentNodeId: (): string => node.id,
          },
          queries: {
            isEditable: (): boolean => true,
            currentNode: (): Node => node,
            inheritedAttributes: (): ReadonlyMap<string, readonly InheritedAttribute[]> => new Map(),
          },
          actions: { createAnnotationShapes: add },
        },
      },
    ],
  });
}

it('recognises headerFooter as formeWork without renaming stored annotations or adding a duplicate', async (): Promise<void> => {
  stubResizeObserver();
  const model: RamenModel = RamenModel.create('Legacy annotation');
  const node: Node = model.createNode({ name: 'Note', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const add: ReturnType<typeof vi.fn<(inputs: readonly AnnotationShapeInput[]) => Promise<void>>> = vi
    .fn()
    .mockResolvedValue(undefined);

  model.createAnnotationShape({ node, type: 'headerFooter' });
  configure(model, node, add);
  const fixture: ComponentFixture<AnnotationVocabulariesComponent> = TestBed.createComponent(AnnotationVocabulariesComponent);

  fixture.componentRef.setInput('nodeId', node.id);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const input: HTMLInputElement | null = host.querySelector('input[type="search"]');

  if (!input) throw new Error('Missing search field.');

  input.value = 'fw';
  input.dispatchEvent(new Event('input'));
  await fixture.whenStable();
  const choice: HTMLButtonElement | null = host.querySelector('.vocabulary-choice');

  expect(choice?.getAttribute('aria-label')).toBe('Added: formeWork');
  choice?.click();
  expect(add).not.toHaveBeenCalled();
  expect(model.getAnnotationShapes().map((entry: { type: string }): string => entry.type)).toEqual(['headerFooter']);
});
