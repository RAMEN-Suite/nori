import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { ModelRef } from '@ramen-suite/core/model';
import type { AnnotationShape, RelationOption } from '@ramen-suite/core/ramen';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { WorkspaceService } from '../../../../../../services/workspace/workspace.service';
import { ShapeRelationFormComponent } from './shape-relation-form.component';
import { provideEnglishTranslations } from '../../../../../../../testing/translations';
import { stubResizeObserver } from '../../../../../../../testing/dom';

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
let relationChoices: readonly RelationOption[] = choices;

beforeEach((): void => {
  stubResizeObserver();
  relationChoices = choices;
  update.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      provideEnglishTranslations(),
      {
        provide: WorkspaceService,
        useValue: {
          store: {
            currentModel: (): object => ({}),
            currentNodeId: (): string => 'annotation',
            currentNodeColours: (): object => ({}),
            getDraft: (): object => ({ suggestAnnotationShapeOptions: (): object => ({ relations: relationChoices }) }),
          },
          queries: { resolveNode: (): undefined => undefined },
          actions: { updateAnnotationShape: update },
          context: (): object => ({ projectId: 'project', modelId: 'FaYndUsaDRKAQ7KS' }),
          isCurrent: (): boolean => true,
        },
      },
    ],
  });
});

afterEach((): void => {
  vi.unstubAllGlobals();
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
    (item: HTMLButtonElement): boolean => item.textContent.trim() === label,
  );

  if (!button) throw new Error('Missing ' + label);

  button.click();
}

function toggle(host: HTMLElement, label: string): void {
  const row: HTMLLabelElement | undefined = [...host.querySelectorAll<HTMLLabelElement>('label.rule-setting')].find(
    (item: HTMLLabelElement): boolean => item.textContent.trim() === label,
  );
  const input: HTMLInputElement | null | undefined = row?.querySelector('input');

  if (!input) throw new Error('Missing setting: ' + label);

  input.click();
}

it('offers readable choices and uses the model suggestion when selecting the first target', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await create();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(host.textContent).toContain('Annotates');
  expect(host.textContent).toContain('References');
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

  click(host, 'References');
  await fixture.whenStable();

  for (const checkbox of host.querySelectorAll<HTMLInputElement>('.shape-relation-choice input')) checkbox.click();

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

it('saves the simple requirement and multiple-target settings without changing another rule', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await existing('count');
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(host.querySelector('.shape-relation-choice')).toBeNull();
  expect(host.querySelector('sui-input-number')).toBeNull();

  toggle(host, 'A target is required');
  await fixture.whenStable();
  toggle(host, 'Allow multiple targets per annotation');
  await fixture.whenStable();

  expect(update).toHaveBeenCalledTimes(2);
  expect(update.mock.calls[1]?.[1]).toMatchObject({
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

  toggle(host, 'A target is required');
  await fixture.whenStable();

  expect(host.querySelector('[role=alert]')?.textContent).toContain('The count exceeds the modelled relationship.');
  expect(fixture.componentInstance.hasChanges()).toBe(true);
});

it('creates a rule directly in its fixed category without offering another direction', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await create();

  fixture.componentRef.setInput('fixedDirection', 'outgoing');
  fixture.componentRef.setInput('section', 'targets');
  fixture.componentRef.setInput('autoSave', true);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(host.querySelector('.rule-kind')).toBeNull();

  const labels: string[] = [...host.querySelectorAll('label')].map((label: HTMLLabelElement): string => label.textContent.trim());

  expect(labels).toEqual(['Person', 'Place']);

  host.querySelector<HTMLInputElement>('input[type=checkbox]')?.click();
  await fixture.whenStable();

  expect(update).toHaveBeenCalledWith('shape', {
    relations: [{ direction: 'outgoing', relationIds: [choices[2]?.ref], bounds: { lowerBound: 1, upperBound: 1 } }],
  });
});

it('keeps existing custom limits when target types change and makes their controls available', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await existing('targets');

  fixture.componentRef.setInput('section', 'all');
  fixture.componentRef.setInput('fixedDirection', 'incoming');
  fixture.componentRef.setInput('shape', {
    id: 'shape',
    annotationId: 'annotation',
    type: 'person',
    properties: [],
    relations: [{ direction: 'incoming', relationIds: ['annotates'.padEnd(16, '0')], bounds: { lowerBound: 2, upperBound: 5 } }],
  } satisfies AnnotationShape);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(host.querySelectorAll('sui-input-number')).toHaveLength(2);
  expect(update).not.toHaveBeenCalled();

  host.querySelectorAll<HTMLInputElement>('.shape-relation-choice input')[1]?.click();
  await fixture.whenStable();

  expect(update.mock.calls[0]?.[1]).toMatchObject({ relations: [{ bounds: { lowerBound: 2, upperBound: 5 } }] });
});

it('starts an annotation carrier rule with one item when the model allows that default', async (): Promise<void> => {
  const carrier: RelationOption = {
    ...option('annotates', 'incoming', 'Text'),
    suggestedBounds: { lowerBound: 0, upperBound: -1 },
    cardinalityOptions: [
      { lowerBound: 0, upperBound: -1 },
      { lowerBound: 1, upperBound: 1 },
    ],
  };

  relationChoices = [carrier];
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await create();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  host.querySelector<HTMLInputElement>('.shape-relation-choice input')?.click();
  await fixture.whenStable();
  await fixture.componentInstance.commit();

  expect(update.mock.calls[0]?.[1]).toMatchObject({
    relations: [{ direction: 'incoming', bounds: { lowerBound: 1, upperBound: 1 } }],
  });
});

it('creates a rule from a first chip selection and reports its index without a dialog', async (): Promise<void> => {
  const fixture: ComponentFixture<ShapeRelationFormComponent> = await create();

  fixture.componentRef.setInput('targetsMode', 'chips');
  fixture.componentRef.setInput('fixedDirection', 'incoming');
  fixture.componentRef.setInput('section', 'targets');
  fixture.componentRef.setInput('autoSave', true);
  const saved: (index: number) => void = vi.fn<(index: number) => void>();

  fixture.componentInstance.saved.subscribe(saved);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(host.querySelectorAll('.rule-target-choice[aria-pressed="false"]')).toHaveLength(2);

  host.querySelector<HTMLButtonElement>('.rule-target-choice')?.click();
  await fixture.whenStable();

  expect(saved).toHaveBeenCalledExactlyOnceWith(0);
  expect(update).toHaveBeenCalledExactlyOnceWith('shape', {
    relations: [{ direction: 'incoming', relationIds: [choices[0]?.ref], bounds: { lowerBound: 1, upperBound: 1 } }],
  });
});
