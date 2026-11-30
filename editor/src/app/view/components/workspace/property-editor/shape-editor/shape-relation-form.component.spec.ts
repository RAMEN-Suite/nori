import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { ModelRef } from '@ramen-suite/core/model';
import type { AnnotationShape, RelationOption } from '@ramen-suite/core/ramen';
import { beforeEach, expect, it, vi } from 'vitest';
import en from '../../../../../i18n/en.json';
import { TranslationLoader } from '../../../../../i18n/translation-loader';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { ShapeRelationFormComponent } from './shape-relation-form.component';

const update: ReturnType<typeof vi.fn> = vi.fn();
function option(id: string, direction: 'incoming' | 'outgoing', target: string): RelationOption {
  return {
    modelId: 'FaYndUsaDRKAQ7KS',
    relationId: id.padEnd(16, '0'),
    ref: ModelRef.qualify('FaYndUsaDRKAQ7KS', id.padEnd(16, '0')),
    direction,
    name: direction === 'incoming' ? 'HAS_ANNOTATION' : 'REFERS_TO',
    targetNodeId: target,
    targetName: target,
    compatibleTargetNodeIds: [target],
    modelledBounds: { lowerBound: 0, upperBound: -1 },
    suggestedBounds: { lowerBound: 1, upperBound: 1 },
    cardinalityOptions: [],
  };
}
const choices: readonly RelationOption[] = [
  option('annotates', 'incoming', 'Text'),
  option('letter', 'incoming', 'Letter'),
  option('person', 'outgoing', 'Person'),
  option('place', 'outgoing', 'Place'),
];
beforeEach((): void => {
  update.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader }),
      {
        provide: WorkspaceService,
        useValue: {
          store: {
            currentModel: (): object => ({}),
            currentNodeId: (): string => 'annotation',
            currentNodeColours: (): object => ({}),
            getDraft: (): object => ({ suggestAnnotationShapeOptions: (): object => ({ relations: choices }) }),
          },
          queries: { resolveNode: (): undefined => undefined },
          actions: { updateAnnotationShape: update },
          context: (): object => ({ projectId: 'project', modelId: 'FaYndUsaDRKAQ7KS' }),
          isCurrent: (): boolean => true,
        },
      },
    ],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
});
async function create(): Promise<ComponentFixture<ShapeRelationFormComponent>> {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = TestBed.createComponent(ShapeRelationFormComponent);
  const shape: AnnotationShape = { id: 'shape', annotationId: 'annotation', type: 'person', properties: [], relations: [] };
  fixture.componentRef.setInput('shape', shape);
  fixture.componentRef.setInput('ownerModelId', 'FaYndUsaDRKAQ7KS');
  await fixture.whenStable();
  return fixture;
}
function click(host: HTMLElement, label: string): void {
  const button: HTMLButtonElement | undefined = [...host.querySelectorAll('button')].find(
    (item) => item.textContent.trim() === label,
  );
  if (!button) throw new Error('Missing ' + label);
  button.click();
}
it('offers readable choices and uses the model suggestion when selecting the first target', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await create();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  expect(host.textContent).toContain('Annotates');
  expect(host.textContent).toContain('Refers to');
  expect(fixture.componentInstance.canSubmit()).toBe(false);
  host.querySelector<HTMLInputElement>('input[type=checkbox]')?.click();
  await fixture.whenStable();
  await fixture.componentInstance.commit();
  expect(update).toHaveBeenCalledWith('shape', {
    relations: [
      {
        direction: 'incoming',
        relationIds: [ModelRef.qualify('FaYndUsaDRKAQ7KS', 'annotates'.padEnd(16, '0'))],
        bounds: { lowerBound: 1, upperBound: 1 },
      },
    ],
  });
});
it('keeps multiple targets in one rule with a shared count', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await create();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  click(host, 'Refers to');
  await fixture.whenStable();
  for (const checkbox of host.querySelectorAll<HTMLInputElement>('input[type=checkbox]')) checkbox.click();
  await fixture.whenStable();
  click(host, 'Exactly one');
  await fixture.whenStable();
  await fixture.componentInstance.commit();
  expect(update).toHaveBeenCalledWith('shape', {
    relations: [
      {
        direction: 'outgoing',
        relationIds: [
          ModelRef.qualify('FaYndUsaDRKAQ7KS', 'person'.padEnd(16, '0')),
          ModelRef.qualify('FaYndUsaDRKAQ7KS', 'place'.padEnd(16, '0')),
        ],
        bounds: { lowerBound: 1, upperBound: 1 },
      },
    ],
  });
});
it('does not save a rule without targets', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await create();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  click(host, 'Exactly one');
  await fixture.whenStable();
  await fixture.componentInstance.commit();
  expect(fixture.componentInstance.canSubmit()).toBe(false);
  expect(update).not.toHaveBeenCalled();
});

async function existing(section: 'targets' | 'count'): Promise<ComponentFixture<ShapeRelationFormComponent>> {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await create();
  fixture.componentRef.setInput('shape', {
    id: 'shape',
    annotationId: 'annotation',
    type: 'person',
    properties: [],
    relations: [
      { direction: 'incoming', relationIds: ['annotates'.padEnd(16, '0')], bounds: { lowerBound: 1, upperBound: 1 } },
      { direction: 'outgoing', relationIds: ['person'.padEnd(16, '0')], bounds: { lowerBound: 1, upperBound: 1 } },
    ],
  } satisfies AnnotationShape);
  fixture.componentRef.setInput('index', 0);
  fixture.componentRef.setInput('autoSave', true);
  fixture.componentRef.setInput('section', section);
  await fixture.whenStable();
  return fixture;
}
it('saves target edits immediately without changing another rule', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await existing('targets');
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  expect(host.textContent).not.toContain('How many?');
  host.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1]?.click();
  await fixture.whenStable();
  expect(update).toHaveBeenCalledOnce();
  expect(update.mock.calls[0]?.[1]).toMatchObject({
    relations: [
      {
        direction: 'incoming',
        relationIds: [
          ModelRef.qualify('FaYndUsaDRKAQ7KS', 'annotates'.padEnd(16, '0')),
          ModelRef.qualify('FaYndUsaDRKAQ7KS', 'letter'.padEnd(16, '0')),
        ],
        bounds: { lowerBound: 1, upperBound: 1 },
      },
      { direction: 'outgoing', relationIds: ['person'.padEnd(16, '0')], bounds: { lowerBound: 1, upperBound: 1 } },
    ],
  });
});
it('saves cardinality presets immediately while retaining the selected targets', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await existing('count');
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  expect(host.querySelector('input[type=checkbox]')).toBeNull();
  click(host, 'Any number');
  await fixture.whenStable();
  expect(update).toHaveBeenCalledOnce();
  expect(update.mock.calls[0]?.[1]).toMatchObject({
    relations: [
      {
        direction: 'incoming',
        relationIds: [ModelRef.qualify('FaYndUsaDRKAQ7KS', 'annotates'.padEnd(16, '0'))],
        bounds: { lowerBound: 0, upperBound: -1 },
      },
      { direction: 'outgoing', bounds: { lowerBound: 1, upperBound: 1 } },
    ],
  });
});
it('explains why the last target cannot be removed instead of saving an empty rule', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await existing('targets');
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLInputElement>('input[type=checkbox]')?.click();
  await fixture.whenStable();
  expect(update).not.toHaveBeenCalled();
  expect(host.querySelector('[role=alert]')?.textContent).toContain('Choose at least one target.');
});
it('shows failed saves inside the compact editor and keeps the model untouched', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await existing('count');
  update.mockRejectedValueOnce(new Error('The count exceeds the modelled relationship.'));
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  click(host, 'Any number');
  await fixture.whenStable();
  expect(host.querySelector('[role=alert]')?.textContent).toContain('The count exceeds the modelled relationship.');
  expect(fixture.componentInstance.hasChanges()).toBe(true);
});
