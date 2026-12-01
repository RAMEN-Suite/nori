import { signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { type AttributeInput, type Node, type DataTypeSuggestion } from '@ramen-suite/core/model';
import { RamenModel, RAMEN_ELEMENT } from '@ramen-suite/core/ramen';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ApplicationState } from '../../../../../states/application.state';
import { type NodeDefinition, type InheritedAttribute } from '../../../../../models/workspace-details';
import { ModelQueries } from '../../../../../utils/model-queries';
import en from '../../../../../i18n/en.json';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { PropertySuggestionsComponent } from './property-suggestions.component';
import { provideEnglishTranslations } from '../../../../../../testing/translations';

interface SuggestionFixture {
  readonly id: string;
  readonly properties: readonly AttributeInput[];
}
const motionEnabled: WritableSignal<boolean> = signal(false);
const nodeId: WritableSignal<string> = signal('first');
const currentNode: WritableSignal<Node | null> = signal(null);
const editable: WritableSignal<boolean> = signal(true);
const chain: WritableSignal<readonly NodeDefinition[]> = signal([]);
const types: WritableSignal<readonly DataTypeSuggestion[]> = signal([]);
const inherited: WritableSignal<ReadonlyMap<string, readonly InheritedAttribute[]>> = signal(new Map());

beforeEach((): void => {
  nodeId.set('first');
  motionEnabled.set(false);
  currentNode.set(null);
  editable.set(true);
  chain.set([]);
  types.set([]);
  inherited.set(new Map());
  TestBed.configureTestingModule({
    providers: [
      { provide: ApplicationState, useValue: { isMotionEnabled: motionEnabled } },
      provideEnglishTranslations(),
      {
        provide: WorkspaceService,
        useValue: {
          store: { currentNodeId: nodeId },
          queries: {
            isNodeEditable: editable,
            currentNode,
            currentNodeChain: chain,
            inheritedAttributes: inherited,
            dataTypeSuggestions: types,
          },
        },
      },
    ],
  });
  provideTranslations();
});

function provideTranslations(): void {
  TestBed.inject(TranslocoService).setTranslation(
    {
      ...en,
      editor: {
        ...en.editor,
        propertySuggestions: {
          ...en.editor.propertySuggestions,
          ...Object.fromEntries(
            [...Array.from({ length: 9 }, (_: unknown, index: number): string => String(index)), 'fifth'].flatMap(
              (id: string): [string, string][] => [
                [id, `Suggestion ${id}`],
                [`${id}Hint`, 'Example suggestion.'],
              ],
            ),
          ),
        },
      },
    },
    'en',
  );
}

async function catalogue(count: number): Promise<{
  fixture: ComponentFixture<PropertySuggestionsComponent>;
  items: WritableSignal<readonly SuggestionFixture[]>;
  host: HTMLElement;
}> {
  const fixture: ComponentFixture<PropertySuggestionsComponent> = TestBed.createComponent(PropertySuggestionsComponent);
  const items: WritableSignal<readonly SuggestionFixture[]> = signal(
    Array.from({ length: count }, (_: unknown, index: number): SuggestionFixture => ({
      id: String(index),
      properties: [{ name: `field${index}`, typeId: 'String' }],
    })),
  );

  // Supply a larger catalogue without adding speculative suggestions to the real model editor.
  Object.defineProperty(fixture.componentInstance, 'suggestions', { value: items });
  await fixture.whenStable();

  return { fixture, items, host: fixture.nativeElement as HTMLElement };
}

function visibleButtons(host: HTMLElement): HTMLButtonElement[] {
  return [...host.querySelectorAll<HTMLButtonElement>('.suggestion-context button')].filter(
    (button: HTMLButtonElement): boolean => !button.closest('[inert]'),
  );
}

it('always shows navigation and enables it for additional pages', async (): Promise<void> => {
  const {
    fixture,
    items,
    host,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(4);

  expect(host.querySelector('[aria-label="Next suggestions"]')?.getAttribute('aria-disabled')).toBe('true');
  expect(host.querySelector('[aria-label="Previous suggestions"]')?.getAttribute('aria-disabled')).toBe('true');
  expect(visibleButtons(host)).toHaveLength(4);

  items.update((values: readonly SuggestionFixture[]): SuggestionFixture[] => [...values, { id: 'fifth', properties: [] }]);
  await fixture.whenStable();
  const next: HTMLButtonElement | null = host.querySelector('[aria-label="Next suggestions"]');

  expect(next?.getAttribute('aria-disabled')).not.toBe('true');

  next?.click();
  await fixture.whenStable();

  expect(host.querySelector('.suggestion-context')?.getAttribute('data-page')).toBe('1');
  expect(visibleButtons(host)).toHaveLength(1);
  expect(host.querySelector('[aria-label="Next suggestions"]')?.getAttribute('aria-disabled')).toBe('true');

  host.querySelector<HTMLButtonElement>('[aria-label="Previous suggestions"]')?.click();
  await fixture.whenStable();

  expect(visibleButtons(host)).toHaveLength(4);
});

it('keeps a valid page when suggestions disappear and resets when changing nodes', async (): Promise<void> => {
  const {
    fixture,
    items,
    host,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(9);

  host.querySelector<HTMLButtonElement>('[aria-label="Next suggestions"]')?.click();
  await fixture.whenStable();
  host.querySelector<HTMLButtonElement>('[aria-label="Next suggestions"]')?.click();
  await fixture.whenStable();

  expect(visibleButtons(host)).toHaveLength(1);

  items.update((values: readonly SuggestionFixture[]): SuggestionFixture[] => values.slice(0, 5));
  await fixture.whenStable();

  expect(visibleButtons(host)).toHaveLength(1);
  expect(host.querySelector('.suggestion-context')?.getAttribute('data-page')).toBe('1');

  nodeId.set('second');
  await fixture.whenStable();

  expect(host.querySelector('.suggestion-context')?.getAttribute('data-page')).toBe('0');
  expect(visibleButtons(host)).toHaveLength(4);
});

it('supports arrow keys while keeping focus outside the hidden page', async (): Promise<void> => {
  const {
    fixture,
    host,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(5);
  const viewport: HTMLElement | null = host.querySelector('.suggestion-viewport');

  visibleButtons(host)[0]?.focus();
  visibleButtons(host)[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await fixture.whenStable();

  expect(document.activeElement).toBe(viewport);
  expect(visibleButtons(host)).toHaveLength(1);
});

it('changes pages on horizontal touch swipes but ignores short gestures', async (): Promise<void> => {
  const {
    fixture,
    host,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(5);
  const viewport: HTMLElement | null = host.querySelector('.suggestion-viewport');
  const pointer: (type: string, clientX: number) => void = (type: string, clientX: number): void => {
    const event: MouseEvent = new MouseEvent(type, { clientX, bubbles: true });

    Object.defineProperty(event, 'pointerType', { value: 'touch' });
    viewport?.dispatchEvent(event);
  };

  pointer('pointerdown', 150);
  pointer('pointerup', 130);
  await fixture.whenStable();

  expect(visibleButtons(host)).toHaveLength(4);

  pointer('pointerdown', 150);
  pointer('pointerup', 50);
  await fixture.whenStable();

  expect(visibleButtons(host)).toHaveLength(1);

  pointer('pointerdown', 50);
  pointer('pointerup', 150);
  await fixture.whenStable();

  expect(visibleButtons(host)).toHaveLength(4);
});

function selectSuggestionNode(draft: RamenModel, node: Node): void {
  currentNode.set(node);
  nodeId.set(node.id);
  chain.set(ModelQueries.nodeAncestors(draft, node.id));
  types.set(draft.suggestDataTypes());
}

it('preserves suggestion content and appearance throughout a node switch, then publishes the new suggestions together', async (): Promise<void> => {
  const draft: RamenModel = RamenModel.create('Suggestions');
  const text: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const person: Node = draft.createNode({ name: 'Person', refines: RAMEN_ELEMENT.ENTITY }).element;

  selectSuggestionNode(draft, text);
  const fixture: ComponentFixture<PropertySuggestionsComponent> = TestBed.createComponent(PropertySuggestionsComponent);
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const labels: () => string[] = (): string[] =>
    visibleButtons(host).map((button: HTMLButtonElement): string => button.textContent.trim());

  await fixture.whenStable();
  const initial: string[] = labels();
  const oldSuggestion: HTMLButtonElement | undefined = visibleButtons(host)[0];

  expect(initial).toHaveLength(4);
  expect(initial[0]).toContain('Add Provenance');
  expect(initial[3]).toContain('Add Language');

  fixture.componentRef.setInput('disabled', true);
  await fixture.whenStable();
  currentNode.set(null);
  editable.set(false);
  chain.set([]);
  types.set([]);
  await fixture.whenStable();

  expect(labels()).toEqual(initial);
  expect(host.inert).toBe(true);
  expect(
    visibleButtons(host).every((button: HTMLButtonElement): boolean => button.getAttribute('aria-disabled') !== 'true'),
  ).toBe(true);

  selectSuggestionNode(draft, person);
  editable.set(true);
  await fixture.whenStable();

  expect(labels()).toEqual(initial);

  fixture.componentRef.setInput('disabled', false);
  await fixture.whenStable();

  expect(labels()).toHaveLength(1);
  expect(labels()[0]).toContain('Add Provenance');
  expect(oldSuggestion?.isConnected).toBe(false);
  expect(host.inert).toBe(false);
  expect(host.querySelectorAll('.suggestion-context')).toHaveLength(1);
});

it('puts provenance first, with optional language lists and a single media type', async (): Promise<void> => {
  const draft: RamenModel = RamenModel.create('Content suggestions');
  const text: Node = draft.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;

  selectSuggestionNode(draft, text);
  const fixture: ComponentFixture<PropertySuggestionsComponent> = TestBed.createComponent(PropertySuggestionsComponent);
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  let added: readonly AttributeInput[] = [];

  fixture.componentInstance.add.subscribe((properties: readonly AttributeInput[]): void => {
    added = properties;
  });
  await fixture.whenStable();
  const buttons: HTMLButtonElement[] = visibleButtons(host);

  expect(buttons.map((button: HTMLButtonElement): string => button.textContent.trim())).toEqual([
    expect.stringContaining('Add Provenance'),
    expect.stringContaining('Add Text'),
    expect.stringContaining('Add Image'),
    expect.stringContaining('Add Language'),
  ]);

  buttons[3]?.click();

  expect(added).toEqual([{ name: 'language', typeId: 'String', bounds: { lowerBound: 0, upperBound: -1 } }]);

  host.querySelector<HTMLButtonElement>('[aria-label="Next suggestions"]')?.click();
  await fixture.whenStable();

  expect(visibleButtons(host)).toHaveLength(1);
  expect(visibleButtons(host)[0]?.textContent).toContain('Add Media Type');

  visibleButtons(host)[0]?.click();

  expect(added).toEqual([{ name: 'format', typeId: 'String', bounds: { lowerBound: 0, upperBound: 1 } }]);
});

it('keeps the current suggestion page until the new node is ready, then resets its whole group', async (): Promise<void> => {
  const {
    fixture,
    host,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(5);

  host.querySelector<HTMLButtonElement>('[aria-label="Next suggestions"]')?.click();
  await fixture.whenStable();
  const previousGroup: HTMLElement | null = host.querySelector('.suggestion-context');

  expect(previousGroup?.getAttribute('data-page')).toBe('1');

  fixture.componentRef.setInput('disabled', true);
  nodeId.set('second');
  await fixture.whenStable();

  expect(host.querySelector('.suggestion-context')).toBe(previousGroup);
  expect(previousGroup?.getAttribute('data-page')).toBe('1');

  fixture.componentRef.setInput('disabled', false);
  await fixture.whenStable();

  expect(host.querySelector('.suggestion-context')).not.toBe(previousGroup);
  expect(previousGroup?.isConnected).toBe(false);
  expect(host.querySelector('.suggestion-context')?.getAttribute('data-page')).toBe('0');
});

it('removes only the changed suggestion and retains the other buttons without recreating the group', async (): Promise<void> => {
  const {
    fixture,
    host,
    items,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(5);
  const group: Element | null = host.querySelector('.suggestion-context');
  const before: HTMLButtonElement[] = visibleButtons(host);

  items.update((values: readonly SuggestionFixture[]): readonly SuggestionFixture[] => values.slice(1));
  await fixture.whenStable();
  const after: HTMLButtonElement[] = visibleButtons(host);

  expect(host.querySelector('.suggestion-context')).toBe(group);
  expect(before[0]?.isConnected).toBe(false);
  expect(after.slice(0, 3)).toEqual(before.slice(1));
  expect(after[3]?.textContent).toContain('Suggestion 4');
});

interface MotionRecord {
  readonly element: Element;
  readonly frames: Keyframe[];
  readonly finish: () => void;
  readonly cancel: () => void;
}
const originalAnimate: PropertyDescriptor | undefined = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');

afterEach((): void => {
  vi.restoreAllMocks();

  if (originalAnimate) Object.defineProperty(Element.prototype, 'animate', originalAnimate);
  else Reflect.deleteProperty(Element.prototype, 'animate');
});

function recordAnimation(element: Element, frames: Keyframe[], motions: MotionRecord[]): Animation {
  let finish: () => void = (): void => undefined;
  const finished: Promise<Animation> = new Promise((resolve: (value: Animation | PromiseLike<Animation>) => void): void => {
    finish = (): void => resolve(animation);
  });
  const cancel: () => void = vi.fn((): void => finish());
  const animation: Animation = { finished, cancel } as unknown as Animation;

  motions.push({ element, frames, finish, cancel });

  return animation;
}

function enableMotion(): MotionRecord[] {
  const motions: MotionRecord[] = [];

  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value: function (this: Element, frames: Keyframe[]): Animation {
      return recordAnimation(this, frames, motions);
    },
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement): DOMRect {
    const column: number = Number(this.style.gridColumn) || 1;

    return new DOMRect((column - 1) * 100, 0, 92, 56);
  });
  motionEnabled.set(true);

  return motions;
}

it('does not animate initial appearance, node switches or page switches', async (): Promise<void> => {
  const motions: MotionRecord[] = enableMotion();
  const {
    fixture,
    host,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(5);

  expect(motions).toHaveLength(0);

  const previous: Element | null = host.querySelector('.suggestion-context');

  nodeId.set('second');
  await fixture.whenStable();

  expect(host.querySelector('.suggestion-context')).not.toBe(previous);

  host.querySelector<HTMLButtonElement>('[aria-label="Next suggestions"]')?.click();
  await fixture.whenStable();

  expect(host.querySelector('.suggestion-context')?.getAttribute('data-page')).toBe('1');
  expect(motions).toHaveLength(0);
  expect(host.inert).toBe(false);
});

it('removes an item immediately and only slides retained buttons left', async (): Promise<void> => {
  const motions: MotionRecord[] = enableMotion();
  const {
    fixture,
    host,
    items,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(5);
  const before: HTMLButtonElement[] = visibleButtons(host);

  items.update((values: readonly SuggestionFixture[]): readonly SuggestionFixture[] => values.slice(1));
  await fixture.whenStable();

  await vi.waitFor((): void => expect(motions).toHaveLength(3));
  expect(before[0]?.isConnected).toBe(false);
  expect(visibleButtons(host).slice(0, 3)).toEqual(before.slice(1));
  expect(motions.map((motion: MotionRecord): Element => motion.element)).toEqual(before.slice(1));

  for (const motion of motions) {
    expect(motion.frames).toEqual([{ transform: 'translateX(100px)' }, { transform: 'translateX(0)' }]);

    motion.finish();
  }

  await vi.waitFor((): void => expect(host.inert).toBe(false));
});

it('inserts a returning item in its slot and only pushes the retained buttons right', async (): Promise<void> => {
  const motions: MotionRecord[] = enableMotion();
  const {
    fixture,
    host,
    items,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(5);
  const original: readonly SuggestionFixture[] = items();

  items.set(original.slice(1));
  await fixture.whenStable();

  await vi.waitFor((): void => expect(motions).toHaveLength(3));

  for (const motion of motions) motion.finish();

  await vi.waitFor((): void => expect(host.inert).toBe(false));

  const retained: HTMLButtonElement[] = visibleButtons(host).slice(0, 3);

  items.set(original);
  await fixture.whenStable();

  await vi.waitFor((): void => expect(motions).toHaveLength(6));
  expect(visibleButtons(host).slice(1)).toEqual(retained);
  expect(motions.slice(3).map((motion: MotionRecord): Element => motion.element)).toEqual(retained);

  for (const motion of motions.slice(3)) {
    expect(motion.frames).toEqual([{ transform: 'translateX(-100px)' }, { transform: 'translateX(0)' }]);

    motion.finish();
  }

  await vi.waitFor((): void => expect(host.inert).toBe(false));
});

it('cancels pending row movement immediately when switching nodes', async (): Promise<void> => {
  const motions: MotionRecord[] = enableMotion();
  const {
    fixture,
    host,
    items,
  }: {
    fixture: ComponentFixture<PropertySuggestionsComponent>;
    items: WritableSignal<readonly SuggestionFixture[]>;
    host: HTMLElement;
  } = await catalogue(5);

  items.update((values: readonly SuggestionFixture[]): readonly SuggestionFixture[] => values.slice(1));
  await fixture.whenStable();

  await vi.waitFor((): void => expect(motions).toHaveLength(3));

  const previous: Element | null = host.querySelector('.suggestion-context');

  nodeId.set('second');
  await fixture.whenStable();

  expect(previous?.isConnected).toBe(false);
  expect(motions).toHaveLength(3);

  for (const motion of motions) expect(motion.cancel).toHaveBeenCalled();

  expect(host.inert).toBe(false);
});
