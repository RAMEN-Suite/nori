import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { type Literal } from '@ramen-suite/core/model';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { LiteralListComponent } from './literal-list.component';
import { ApplicationState } from '../../../../states/application.state';
import { provideTestConfirmation } from '../../../../../testing/dialogs';
import { provideEnglishTranslations } from '../../../../../testing/translations';
import { requireElement, stubResizeObserver } from '../../../../../testing/dom';

const draft: Literal = { id: 'draft00000000001', name: 'Draft', literal: 'draft' };
const review: Literal = { id: 'review0000000001', name: 'In review', literal: 'in_review' };
let fixture: ComponentFixture<LiteralListComponent>;
let host: HTMLElement;

beforeEach(async (): Promise<void> => {
  stubResizeObserver();
  TestBed.configureTestingModule({
    providers: [
      provideEnglishTranslations(),
      provideTestConfirmation(),
      { provide: ApplicationState, useValue: { isMotionEnabled: signal(false) } },
    ],
  });
  fixture = TestBed.createComponent(LiteralListComponent);
  fixture.componentRef.setInput('baseType', 'String');
  fixture.componentRef.setInput('literals', [draft, review]);
  await fixture.whenStable();
  host = fixture.nativeElement as HTMLElement;
});

afterEach((): void => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

async function fill(input: HTMLInputElement, value: string): Promise<void> {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await fixture.whenStable();
}

async function press(input: HTMLInputElement, key: string): Promise<void> {
  input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  await fixture.whenStable();
}

function fields(label: string): HTMLInputElement[] {
  return [...host.querySelectorAll<HTMLInputElement>(`input[aria-label="${label}"]`)];
}

function newName(): HTMLInputElement {
  return requireElement(host, 'input[aria-label="New value"]', HTMLInputElement);
}

function newValue(): HTMLInputElement {
  return requireElement(host, 'input[aria-label="Stored value"]', HTMLInputElement);
}

function stubNativeDialog(): void {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement): void {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function (this: HTMLDialogElement): void {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    },
  });
}

function buttonByText(container: HTMLElement, text: string): HTMLButtonElement {
  const button: HTMLButtonElement | undefined = [...container.querySelectorAll('button')].find(
    (candidate: HTMLButtonElement): boolean => candidate.textContent.trim() === text,
  );

  if (!button) throw new Error('Button missing: ' + text);

  return button;
}

it('shows name and stored value of each literal', (): void => {
  expect(fields('Name').map((input: HTMLInputElement): string => input.value)).toEqual(['Draft', 'In review']);
  expect(fields('Value').map((input: HTMLInputElement): string => input.value)).toEqual(['draft', 'in_review']);
});

it('adds a value on Enter, derives the stored value and keeps focus in the new row', async (): Promise<void> => {
  newName().focus();
  await fill(newName(), 'final copy');

  expect(newValue().value).toBe('final_copy');

  await press(newName(), 'Enter');

  expect(fixture.componentInstance.literals()[2]).toEqual(expect.objectContaining({ name: 'final copy', literal: 'final_copy' }));
  expect(newName().value).toBe('');
  expect(document.activeElement).toBe(newName());
});

it('keeps an overwritten stored value when the name changes again', async (): Promise<void> => {
  await fill(newName(), 'Final');
  await fill(newValue(), 'FIN');
  await fill(newName(), 'Final copy');

  expect(newValue().value).toBe('FIN');

  newName().dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();

  expect(fixture.componentInstance.literals()[2]).toEqual(expect.objectContaining({ name: 'Final copy', literal: 'FIN' }));
});

it('renames an existing value on blur and keeps its id and overwritten value', async (): Promise<void> => {
  const [name]: HTMLInputElement[] = fields('Name');

  if (!name) throw new Error('Name field missing');

  await fill(name, 'First draft');
  name.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();

  expect(fixture.componentInstance.literals()[0]).toEqual({ id: draft.id, name: 'First draft', literal: 'draft' });
});

it('rejects a duplicate value at the row and keeps the literals unchanged', async (): Promise<void> => {
  await fill(newName(), 'Other');
  await fill(newValue(), 'draft');
  await press(newName(), 'Enter');

  expect(host.querySelector('[role="alert"]')?.textContent).toContain('This value is already used.');
  expect(fixture.componentInstance.literals()).toEqual([draft, review]);
});

it('cancels an edit on Escape', async (): Promise<void> => {
  const [name]: HTMLInputElement[] = fields('Name');

  if (!name) throw new Error('Name field missing');

  await fill(name, 'Changed');
  await press(name, 'Escape');

  expect(fields('Name')[0]?.value).toBe('Draft');
  expect(fixture.componentInstance.literals()).toEqual([draft, review]);
});

it('removes a value only after confirmation', async (): Promise<void> => {
  stubNativeDialog();
  requireElement(host, 'button[aria-label="Remove Draft"]', HTMLButtonElement).click();
  await fixture.whenStable();

  const dialog: HTMLDialogElement = requireElement(host, 'dialog[open]', HTMLDialogElement);

  expect(dialog.textContent).toContain('Remove Draft (draft)? Properties of this data type will no longer accept this value.');
  expect(fixture.componentInstance.literals()).toEqual([draft, review]);

  buttonByText(dialog, 'Cancel').click();
  await fixture.whenStable();

  expect(fixture.componentInstance.literals()).toEqual([draft, review]);

  requireElement(host, 'button[aria-label="Remove Draft"]', HTMLButtonElement).click();
  await fixture.whenStable();
  buttonByText(requireElement(host, 'dialog[open]', HTMLDialogElement), 'Remove value').click();
  await fixture.whenStable();

  expect(fixture.componentInstance.literals()).toEqual([review]);
});

it('names only the value in the confirmation when name and value are the same', async (): Promise<void> => {
  stubNativeDialog();
  fixture.componentRef.setInput('literals', [{ id: 'forty00000000001', name: '40', literal: '40' }]);
  await fixture.whenStable();
  requireElement(host, 'button[aria-label="Remove 40"]', HTMLButtonElement).click();
  await fixture.whenStable();

  expect(requireElement(host, 'dialog[open]', HTMLDialogElement).textContent).toContain(
    'Remove 40? Properties of this data type will no longer accept this value.',
  );
});

it('confirms the removal with the values shown in the row, including unsaved edits', async (): Promise<void> => {
  stubNativeDialog();
  fixture.componentRef.setInput('literals', [{ id: 'forty00000000001', name: '40', literal: '40' }]);
  await fixture.whenStable();
  const value: HTMLInputElement = requireElement(host, 'input[aria-label="Value"]', HTMLInputElement);

  await fill(value, '41');
  requireElement(host, 'button[aria-label="Remove 40"]', HTMLButtonElement).click();
  await fixture.whenStable();

  expect(requireElement(host, 'dialog[open]', HTMLDialogElement).textContent).toContain(
    'Remove 40 (41)? Properties of this data type will no longer accept this value.',
  );

  value.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();

  expect(requireElement(host, 'dialog[open]', HTMLDialogElement).textContent).toContain('Remove 40 (41)?');

  buttonByText(requireElement(host, 'dialog[open]', HTMLDialogElement), 'Remove value').click();
  await fixture.whenStable();

  expect(fixture.componentInstance.literals()).toEqual([]);
});

it('moves a value with the reorder handle', async (): Promise<void> => {
  const handle: HTMLElement = requireElement(host, '[aria-label="Reorder Draft"]', HTMLElement);

  handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }));
  await fixture.whenStable();

  expect(fixture.componentInstance.literals()).toEqual([review, draft]);
});

it('locks the order while a row has unsaved edits', async (): Promise<void> => {
  await fill(newName(), 'Final');

  const handle: HTMLElement = requireElement(host, '[aria-label="Reorder Draft"]', HTMLElement);

  handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }));
  await fixture.whenStable();

  expect(fixture.componentInstance.literals()).toEqual([draft, review]);
});

it('clears the new row when Enter follows typing before the next render', async (): Promise<void> => {
  const name: HTMLInputElement = newName();

  name.value = 'Final';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  await press(name, 'Enter');

  expect(fixture.componentInstance.literals()[2]).toEqual(expect.objectContaining({ name: 'Final', literal: 'Final' }));
  expect(newName().value).toBe('');
  expect(newValue().value).toBe('');
});

it('restores an existing row on Escape before the next render', async (): Promise<void> => {
  const [name]: HTMLInputElement[] = fields('Name');

  if (!name) throw new Error('Name field missing');

  name.value = 'Changed';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  await press(name, 'Escape');

  expect(fields('Name')[0]?.value).toBe('Draft');
  expect(fields('Value')[0]?.value).toBe('draft');
});
