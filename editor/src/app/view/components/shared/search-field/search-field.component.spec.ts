import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { expect, it } from 'vitest';

import { SearchFieldComponent } from './search-field.component';

it('updates its value and clears a non-empty query with Escape only once', async (): Promise<void> => {
  const fixture: ComponentFixture<SearchFieldComponent> = TestBed.createComponent(SearchFieldComponent);

  fixture.componentRef.setInput('label', 'Find a node');
  await fixture.whenStable();
  const field: HTMLInputElement | null = (fixture.nativeElement as HTMLElement).querySelector('input');

  if (!field) throw new Error('Search input missing');

  expect(field.type).toBe('search');
  expect(field.getAttribute('aria-label')).toBe('Find a node');

  field.value = 'Letter';
  field.dispatchEvent(new Event('input'));
  expect(fixture.componentInstance.value()).toBe('Letter');

  const first: KeyboardEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });

  field.dispatchEvent(first);
  expect(fixture.componentInstance.value()).toBe('');
  expect(first.defaultPrevented).toBe(true);

  const second: KeyboardEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });

  field.dispatchEvent(second);
  expect(second.defaultPrevented).toBe(false);
});
