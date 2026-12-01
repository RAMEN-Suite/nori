import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { ModelRef, type Relation } from '@ramen-suite/core/model';
import type { AnnotationShape, RelationOption } from '@ramen-suite/core/ramen';
import { afterEach, beforeEach, expect, it, vi, type MockInstance } from 'vitest';
import en from '../../../../../i18n/en.json';
import { TranslationLoader } from '../../../../../i18n/translation-loader';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { DialogService } from '../../../../../services/interaction/dialog.service';
import { AnnotationRuleRowComponent } from './annotation-rule-row.component';

type ShapeUpdate = (id: string, patch: Partial<AnnotationShape>) => Promise<void>;
const update: ReturnType<typeof vi.fn<ShapeUpdate>> = vi.fn<ShapeUpdate>();
const shape: AnnotationShape = {
  id: 'shape',
  annotationId: 'annotation',
  type: 'paragraph',
  properties: [],
  relations: [{ direction: 'incoming', relationIds: ['annotates'], bounds: { lowerBound: 1, upperBound: 1 } }],
};
const relation: Relation = {
  id: 'annotates',
  kind: 'Relation',
  name: 'HAS_ANNOTATION',
  superTypes: [],
  from: { id: 'from', nodeId: 'text', bounds: { lowerBound: 0, upperBound: -1 } },
  to: { id: 'to', nodeId: 'annotation', bounds: { lowerBound: 0, upperBound: -1 } },
};
const choice: RelationOption = {
  modelId: 'FaYndUsaDRKAQ7KS',
  relationId: 'annotates',
  ref: 'annotates',
  direction: 'incoming',
  name: 'HAS_ANNOTATION',
  targetNodeId: 'text',
  targetName: 'Text',
  compatibleTargetNodeIds: ['text'],
  modelledBounds: { lowerBound: 0, upperBound: -1 },
  suggestedBounds: { lowerBound: 1, upperBound: 1 },
  cardinalityOptions: [],
};
const defaultChoices: readonly RelationOption[] = [
  choice,
  { ...choice, relationId: 'letter', ref: 'letter', targetNodeId: 'letter', targetName: 'Letter' },
  {
    ...choice,
    direction: 'outgoing',
    relationId: 'person',
    ref: 'person',
    targetNodeId: 'person',
    targetName: 'Person',
    name: 'REFERS_TO',
  },
];
let choices: readonly RelationOption[] = [];
let resize: () => void = (): void => undefined;
beforeEach((): void => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      public readonly observe: () => void = vi.fn<() => void>();
      public readonly disconnect: () => void = vi.fn<() => void>();

      public constructor(callback: () => void) {
        resize = callback;
      }
    },
  );
  choices = defaultChoices;
  update.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader }),
      {
        provide: WorkspaceService,
        useValue: {
          queries: { resolveNode: (): undefined => undefined, resolveNodeLabel: (): string => 'Text' },
          store: {
            currentNodeColours: (): object => ({}),
            currentModel: (): object => ({}),
            currentNodeId: (): string => 'annotation',
            getDraft: (): object => ({ suggestAnnotationShapeOptions: (): object => ({ relations: choices }) }),
          },
          actions: { updateAnnotationShape: update },
          context: (): object => ({}),
          isCurrent: (): boolean => true,
        },
      },
    ],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
});
afterEach((): void => {
  vi.unstubAllGlobals();
});
async function create(): Promise<ComponentFixture<AnnotationRuleRowComponent>> {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = TestBed.createComponent(AnnotationRuleRowComponent);
  fixture.componentRef.setInput('relations', [relation]);
  fixture.componentRef.setInput('direction', 'incoming');
  fixture.componentRef.setInput('bounds', shape.relations[0]?.bounds);
  fixture.componentRef.setInput('shape', shape);
  fixture.componentRef.setInput('ownerModelId', 'FaYndUsaDRKAQ7KS');
  fixture.componentRef.setInput('index', 0);
  fixture.componentRef.setInput('editable', true);
  fixture.componentRef.setInput('showRelationLabel', false);
  await fixture.whenStable();
  return fixture;
}
function picker(host: HTMLElement): void {
  const button: HTMLButtonElement | null = host.querySelector('.annotation-rule-target-picker');
  if (!button) throw new Error('Missing target picker');
  button.click();
}
function choiceButton(name: string): HTMLButtonElement {
  const button: HTMLButtonElement | undefined = [...document.querySelectorAll<HTMLButtonElement>('.rule-target-choice')].find(
    (item) => item.textContent.trim() === name,
  );
  if (!button) throw new Error('Missing choice ' + name);
  return button;
}
async function createTwoTargets(): Promise<ComponentFixture<AnnotationRuleRowComponent>> {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  fixture.componentRef.setInput('shape', {
    ...shape,
    relations: [
      { direction: 'outgoing', relationIds: ['person'], bounds: { lowerBound: 0, upperBound: -1 } },
      { direction: 'incoming', relationIds: ['annotates', 'letter'], bounds: { lowerBound: 2, upperBound: 5 } },
    ],
  });
  fixture.componentRef.setInput('index', 1);
  fixture.componentRef.setInput('bounds', { lowerBound: 2, upperBound: 5 });
  fixture.componentRef.setInput('relations', [
    relation,
    { ...relation, id: 'letter', from: { ...relation.from, nodeId: 'letter' } },
  ]);
  await fixture.whenStable();
  return fixture;
}
it('leaves the row noninteractive and replaces Settings, plus and minus with a target picker', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLElement>('.annotation-rule-row')?.click();
  host.querySelector<HTMLElement>('.node-chip')?.click();
  expect(host.querySelector('button[aria-label="Settings"]')).toBeNull();
  expect(host.querySelector('.annotation-rule-add-chip')).toBeNull();
  expect(host.querySelector('.annotation-rule-remove-target')).toBeNull();
  expect(host.querySelector('.annotation-rule-target-picker svg[lucidePencil]')).not.toBeNull();
  expect(host.querySelector('.annotation-rule-actions .annotation-rule-target-picker')?.getAttribute('aria-label')).toBe(
    'Edit targets',
  );
  expect(host.querySelector('.annotation-rule-targets .annotation-rule-target-picker')).toBeNull();
  expect(host.querySelector('.annotation-rule-icon[lucideGitBranch]')).not.toBeNull();
  expect(TestBed.inject(DialogService).current()).toBeNull();
  expect(fixture.componentInstance.isOpen()).toBe(false);
  expect(update).not.toHaveBeenCalled();
});
it('shows all targets in the same direction with selected states and toggles an additional target', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  picker(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  expect(document.querySelectorAll('.rule-target-choice')).toHaveLength(2);
  expect(choiceButton('Text').getAttribute('aria-pressed')).toBe('true');
  expect(choiceButton('Text').querySelector('svg[lucideCheck]')).not.toBeNull();
  expect(choiceButton('Letter').getAttribute('aria-pressed')).toBe('false');
  expect(document.querySelector('.target-chip-options')).not.toBeNull();
  choiceButton('Letter').click();
  await fixture.whenStable();
  expect(update).toHaveBeenCalledExactlyOnceWith('shape', {
    relations: [
      {
        direction: 'incoming',
        relationIds: [ModelRef.qualify(choice.modelId, 'annotates'), ModelRef.qualify(choice.modelId, 'letter')],
        bounds: { lowerBound: 1, upperBound: 1 },
      },
    ],
  });
  expect(choiceButton('Letter').getAttribute('aria-pressed')).toBe('true');
  expect(TestBed.inject(DialogService).current()).toBeNull();
});
it('deselects a target while retaining custom bounds, the original index and other rules', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await createTwoTargets();
  picker(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  choiceButton('Text').click();
  await fixture.whenStable();
  expect(update).toHaveBeenCalledExactlyOnceWith('shape', {
    relations: [
      { direction: 'outgoing', relationIds: ['person'], bounds: { lowerBound: 0, upperBound: -1 } },
      {
        direction: 'incoming',
        relationIds: [ModelRef.qualify(choice.modelId, 'letter')],
        bounds: { lowerBound: 2, upperBound: 5 },
      },
    ],
  });
  expect(choiceButton('Text').getAttribute('aria-pressed')).toBe('false');
  expect(choiceButton('Letter').getAttribute('aria-pressed')).toBe('true');
});
it('keeps the last target selected and explains how to remove the whole rule', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  picker(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  choiceButton('Text').click();
  await fixture.whenStable();
  expect(update).not.toHaveBeenCalled();
  expect(choiceButton('Text').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('[role=alert]')?.textContent).toContain('Keep at least one target.');
});
it('restores selected states after a failed save and permits retry', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await createTwoTargets();
  picker(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  update.mockRejectedValueOnce(new Error('Cannot change targets'));
  choiceButton('Text').click();
  await fixture.whenStable();
  expect(choiceButton('Text').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('[role=alert]')?.textContent).toContain('Cannot change targets');
  choiceButton('Text').click();
  await fixture.whenStable();
  expect(update).toHaveBeenCalledTimes(2);
  expect(document.querySelector('[role=alert]')).toBeNull();
  expect(choiceButton('Text').getAttribute('aria-pressed')).toBe('false');
});
it('edits cardinality only in its popover and never opens a settings dialog', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLButtonElement>('.cardinality-control')?.click();
  await fixture.whenStable();
  const panel: HTMLElement | null = document.querySelector('.nori-cardinality-options');
  expect(panel?.querySelectorAll('sui-input-number')).toHaveLength(2);
  const presets: HTMLButtonElement[] = [...(panel?.querySelectorAll<HTMLButtonElement>('button[aria-pressed]') ?? [])];
  expect(presets).toHaveLength(4);
  expect(presets[2]?.getAttribute('aria-pressed')).toBe('true');
  presets[1]?.click();
  await fixture.whenStable();
  expect(update).toHaveBeenCalledExactlyOnceWith('shape', {
    relations: [
      {
        direction: 'incoming',
        relationIds: ['annotates'],
        bounds: { lowerBound: 0, upperBound: 1 },
      },
    ],
  });
  expect(TestBed.inject(DialogService).current()).toBeNull();
});
it('does not expose editing controls for inherited rules', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  fixture.componentRef.setInput('editable', false);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  expect(host.querySelector('.annotation-rule-target-picker, .cardinality-control, .annotation-rule-actions')).toBeNull();
  expect(host.querySelector('button.node-chip')).not.toBeNull();
  expect(host.querySelector('.annotation-rule-cardinality')?.textContent.trim()).toBe('1');
});
it('removes the whole rule through its existing action and closes the picker', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  const remove: () => void = vi.fn<() => void>();
  fixture.componentInstance.remove.subscribe(remove);
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  picker(host);
  await fixture.whenStable();
  host.querySelector<HTMLButtonElement>('button[aria-label="Remove rule"]')?.click();
  await fixture.whenStable();
  expect(remove).toHaveBeenCalledOnce();
  expect(document.querySelector('.target-chip-options')).toBeNull();
  expect(update).not.toHaveBeenCalled();
});
it.each([
  { min: 0, max: 1, label: '0…1' },
  { min: 0, max: -1, label: '0…∞' },
  { min: 1, max: -1, label: '1…∞' },
  { min: 2, max: 5, label: '2…5' },
])('keeps compact bounds $label', async ({ min, max, label }): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  fixture.componentRef.setInput('bounds', { lowerBound: min, upperBound: max });
  await fixture.whenStable();
  expect((fixture.nativeElement as HTMLElement).querySelector('.annotation-rule-cardinality')?.textContent.trim()).toBe(label);
});
it('adds padding only when targets wrap', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const targets: HTMLElement | null = host.querySelector('.annotation-rule-groups');
  const chip: HTMLElement | null = host.querySelector('.node-chip');
  if (!targets || !chip) throw new Error('Missing targets');
  vi.spyOn(chip, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 24));
  const bounds: MockInstance<() => DOMRect> = vi
    .spyOn(targets, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, 0, 100, 54));
  resize();
  await fixture.whenStable();
  expect(host.querySelector('.is-multiline')).not.toBeNull();
  bounds.mockReturnValue(new DOMRect(0, 0, 200, 24));
  resize();
  await fixture.whenStable();
  expect(host.querySelector('.is-multiline')).toBeNull();
});

it('keeps chip appearance and focus available during a save while blocking concurrent selections', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  picker(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  const letter: HTMLButtonElement = choiceButton('Letter');
  expect(letter.querySelector('.rule-target-check')).not.toBeNull();
  letter.focus();
  expect(document.activeElement).toBe(letter);
  let finish: () => void = (): void => {
    throw new Error('Save has not started');
  };
  update.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  letter.click();
  fixture.detectChanges();
  expect(fixture.componentInstance.isSaving()).toBe(true);
  expect(letter.getAttribute('aria-disabled')).not.toBe('true');
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  expect(host.querySelector('.cardinality-control')?.getAttribute('aria-disabled')).not.toBe('true');
  expect(host.querySelector('.annotation-rule-target-picker')?.getAttribute('aria-disabled')).not.toBe('true');
  expect(document.activeElement).toBe(letter);
  expect(document.querySelector('.target-chip-options')?.getAttribute('aria-busy')).toBe('true');
  expect(document.querySelector<HTMLFormElement>('.cdk-overlay-pane form')?.inert).toBe(false);
  choiceButton('Text').click();
  expect(update).toHaveBeenCalledOnce();
  finish();
  await fixture.whenStable();
  expect(choiceButton('Letter')).toBe(letter);
  expect(letter.getAttribute('aria-pressed')).toBe('true');
});

it('opens the selected target through the existing node navigation output without changing the rule', async (): Promise<void> => {
  const fixture: ComponentFixture<AnnotationRuleRowComponent> = await create();
  const inspect: (reference: string) => void = vi.fn<(reference: string) => void>();
  fixture.componentInstance.inspect.subscribe(inspect);
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLElement>('.annotation-rule-row')?.click();
  expect(inspect).not.toHaveBeenCalled();
  const chip: HTMLButtonElement | null = host.querySelector('button.node-chip');
  if (!chip) throw new Error('Target is not an accessible button');
  chip.click();
  expect(inspect).toHaveBeenCalledExactlyOnceWith('text');
  expect(update).not.toHaveBeenCalled();
  expect(fixture.componentInstance.isOpen()).toBe(false);
});
