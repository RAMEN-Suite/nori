import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import type { Constraint } from '@ramen-suite/core/model';
import { beforeEach, expect, it } from 'vitest';
import { TranslationLoader } from '../../../../i18n/translation-loader';
import en from '../../../../i18n/en.json';
import { ValueRulesComponent } from './value-rules.component';

const imported: Constraint = { id: 'existing', name: 'Existing rule', language: 'regex', expression: '^[A-Z]+$' };
let fixture: ComponentFixture<ValueRulesComponent>;
let host: HTMLElement;

beforeEach(async (): Promise<void> => {
  TestBed.configureTestingModule({
    providers: [provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader })],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
  fixture = TestBed.createComponent(ValueRulesComponent);
  fixture.componentRef.setInput('baseType', 'String');
  fixture.componentRef.setInput('rules', [imported]);
  await fixture.whenStable();
  host = fixture.nativeElement as HTMLElement;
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
  const maximum: HTMLInputElement | null = host.querySelector('input[aria-label="Maximum"]');
  if (!maximum) throw new Error('Missing maximum input');
  fill(maximum, '0');
  await fixture.whenStable();
  expect(fixture.componentInstance.rules()[1]?.expression).toEqual({ maxLength: 0 });
  expect(fixture.componentInstance.rules()[0]).toEqual(imported);
  fill(maximum, '');
  await fixture.whenStable();
  expect(fixture.componentInstance.rules()).toEqual([imported]);
});

it('saves allowed values on blur and removes that restriction when emptied', async (): Promise<void> => {
  const choices: HTMLTextAreaElement | null = host.querySelector('textarea');
  if (!choices) throw new Error('Missing allowed values');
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
  const pattern: HTMLInputElement | null = host.querySelector('input[aria-label="Text pattern"]');
  if (!pattern) throw new Error('Missing pattern input');
  fill(pattern, '^[A-Z]{2}-[0-9]+$');
  pattern.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();
  const saved: readonly Constraint[] = fixture.componentInstance.rules();
  expect(saved[1]?.expression).toEqual({ pattern: '^[A-Z]{2}-[0-9]+$' });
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
