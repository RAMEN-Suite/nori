import { TestBed, type ComponentFixture } from '@angular/core/testing';

import type { Constraint } from '@ramen-suite/core/model';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ValueRulesComponent } from './value-rules.component';
import { provideEnglishTranslations } from '../../../../../testing/translations';
import { requireElement, stubResizeObserver } from '../../../../../testing/dom';

const imported: Constraint = { id: 'existing', name: 'Existing rule', language: 'format', expression: 'uri' };
let fixture: ComponentFixture<ValueRulesComponent>;
let host: HTMLElement;

beforeEach(async (): Promise<void> => {
  stubResizeObserver();
  TestBed.configureTestingModule({
    providers: [provideEnglishTranslations()],
  });
  fixture = TestBed.createComponent(ValueRulesComponent);
  fixture.componentRef.setInput('baseType', 'String');
  fixture.componentRef.setInput('rules', [imported]);
  await fixture.whenStable();
  host = fixture.nativeElement as HTMLElement;
});

afterEach((): void => {
  vi.unstubAllGlobals();
});

it('shows the rule fields immediately without creating restrictions', (): void => {
  expect(host.querySelector('input[aria-label="Minimum"]')).not.toBeNull();
  expect(host.querySelector('input[aria-label="Maximum"]')).not.toBeNull();
  expect(host.querySelector('textarea')).not.toBeNull();
  expect(host.querySelector('input[aria-label="Minimum"]')?.closest('li')).not.toBe(
    host.querySelector('input[aria-label="Maximum"]')?.closest('li'),
  );
  expect(host.querySelector('input[type="checkbox"]')).toBeNull();
  expect(fixture.componentInstance.rules()).toEqual([imported]);
});

it('adds a zero limit directly and removes it when cleared, retaining imported rules', async (): Promise<void> => {
  const maximum: HTMLInputElement = requireElement(host, 'input[aria-label="Maximum"]', HTMLInputElement);

  fill(maximum, '0');
  await fixture.whenStable();

  expect(fixture.componentInstance.rules()[1]?.expression).toEqual({ maxLength: 0 });
  expect(fixture.componentInstance.rules()[0]).toEqual(imported);

  fill(maximum, '');
  await fixture.whenStable();

  expect(fixture.componentInstance.rules()).toEqual([imported]);
});

it('saves allowed values on blur and removes that restriction when emptied', async (): Promise<void> => {
  const choices: HTMLTextAreaElement = requireElement(host, 'textarea', HTMLTextAreaElement);

  fill(choices, 'DRAFT\nREVIEWED');
  choices.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();

  expect(fixture.componentInstance.rules()[1]?.expression).toEqual({ enum: ['DRAFT', 'REVIEWED'] });

  fill(choices, '  \n');
  choices.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();

  expect(fixture.componentInstance.rules()).toEqual([imported]);
  expect(fixture.componentInstance.isValid()).toBe(true);
});

function fill(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

it('saves patterns on blur, keeps the last valid rule on errors and removes cleared patterns', async (): Promise<void> => {
  const pattern: HTMLInputElement = requireElement(host, 'input[aria-label="Text pattern"]', HTMLInputElement);

  fill(pattern, '^[A-Z]{2}-[0-9]+$');
  pattern.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();
  const saved: readonly Constraint[] = fixture.componentInstance.rules();

  expect(saved[1]).toMatchObject({ language: 'regex', expression: '^[A-Z]{2}-[0-9]+$' });
  expect(saved[0]).toEqual(imported);

  fill(pattern, '[');
  pattern.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();

  expect(fixture.componentInstance.isValid()).toBe(false);
  expect(pattern.getAttribute('aria-invalid')).toBe('true');
  expect(pattern.closest('.nori-field-region')?.classList.contains('has-field-error')).toBe(true);
  expect(pattern.closest('.nori-field-region')?.querySelector('.nori-field-error[role=alert]')).not.toBeNull();
  expect(fixture.componentInstance.rules()).toEqual(saved);

  fill(pattern, '');
  pattern.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();

  expect(fixture.componentInstance.rules()).toEqual([imported]);
  expect(fixture.componentInstance.isValid()).toBe(true);
});

it('does not offer a pattern input for numeric or Boolean values', async (): Promise<void> => {
  fixture.componentRef.setInput('baseType', 'Integer');
  await fixture.whenStable();

  expect(host.querySelector('input[aria-label="Text pattern"]')).toBeNull();
  expect(host.querySelector('input[aria-label="Minimum"]')).not.toBeNull();

  fixture.componentRef.setInput('baseType', 'Boolean');
  await fixture.whenStable();

  expect(host.querySelector('input[aria-label="Text pattern"]')).toBeNull();
});

it('shows an existing regex rule as the pattern and edits it in place', async (): Promise<void> => {
  const rule: Constraint = { id: 'regexRule', name: 'Signature', language: 'regex', expression: '^[A-Z]+$', severity: 'warn' };

  fixture.componentRef.setInput('rules', [rule]);
  await fixture.whenStable();
  const pattern: HTMLInputElement = requireElement(host, 'input[aria-label="Text pattern"]', HTMLInputElement);

  expect(pattern.value).toBe('^[A-Z]+$');

  fill(pattern, '^[A-Z]{2}$');
  pattern.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();

  expect(fixture.componentInstance.rules()).toEqual([{ ...rule, expression: '^[A-Z]{2}$' }]);
});
