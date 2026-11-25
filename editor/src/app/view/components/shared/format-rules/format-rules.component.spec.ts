import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { DiagnosticPath, FormatEvaluator, type Constraint } from '@ramen-suite/core/model';
import { Select } from '@sushi-kit/angular';
import { beforeEach, expect, it } from 'vitest';
import en from '../../../../i18n/en.json';
import { TranslationLoader } from '../../../../i18n/translation-loader';
import { FormatRulesComponent } from './format-rules.component';

beforeEach((): void => {
  TestBed.configureTestingModule({
    providers: [provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader })],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
});

it('stores supported formats as RAMEN rules without replacing schema or guided rules', async (): Promise<void> => {
  const fixture: ComponentFixture<FormatRulesComponent> = TestBed.createComponent(FormatRulesComponent);
  const retained: Constraint = { id: 'schema', name: 'Schema', language: 'json-schema', expression: { minLength: 2 } };
  fixture.componentRef.setInput('rules', [retained]);
  await fixture.whenStable();
  for (const [format, valid] of [
    ['email', 'editor@example.org'],
    ['uri', 'https://example.org/'],
    ['uuid', '550e8400-e29b-41d4-a716-446655440000'],
    ['date', '2026-11-24'],
    ['date-time', '2026-11-24T12:00:00Z'],
  ]) {
    fixture.debugElement.query(By.directive(Select)).triggerEventHandler('valueChange', format);
    await fixture.whenStable();
    const rule: Constraint | undefined = fixture.componentInstance
      .rules()
      .find((entry: Constraint): boolean => entry.language === 'format');
    if (!rule) throw new Error('Format rule missing');
    expect(fixture.componentInstance.rules()[0]).toEqual(retained);
    expect(
      new FormatEvaluator().evaluate(rule, {
        modelId: 'm',
        ownerId: 't',
        target: 'dataType',
        value: valid,
        path: DiagnosticPath.root(),
      }),
    ).toHaveLength(0);
    expect(
      new FormatEvaluator().evaluate(rule, {
        modelId: 'm',
        ownerId: 't',
        target: 'dataType',
        value: 'invalid',
        path: DiagnosticPath.root(),
      }),
    ).not.toHaveLength(0);
  }
});

it('preserves the identity and metadata of an existing format and can remove it', async (): Promise<void> => {
  const fixture: ComponentFixture<FormatRulesComponent> = TestBed.createComponent(FormatRulesComponent);
  const existing: Constraint = {
    id: 'format',
    name: 'Editorial date',
    language: 'format',
    expression: 'date',
    severity: 'warn',
    ext: { origin: 'import' },
  };
  fixture.componentRef.setInput('rules', [existing]);
  await fixture.whenStable();
  fixture.debugElement.query(By.directive(Select)).triggerEventHandler('valueChange', 'date-time');
  await fixture.whenStable();
  expect(fixture.componentInstance.rules()).toEqual([{ ...existing, expression: 'date-time' }]);
  fixture.debugElement.query(By.directive(Select)).triggerEventHandler('valueChange', '');
  await fixture.whenStable();
  expect(fixture.componentInstance.rules()).toEqual([]);
});

it('does not modify imported read-only formats', async (): Promise<void> => {
  const fixture: ComponentFixture<FormatRulesComponent> = TestBed.createComponent(FormatRulesComponent);
  const existing: Constraint = { id: 'format', name: 'URI', language: 'format', expression: 'uri' };
  fixture.componentRef.setInput('rules', [existing]);
  fixture.componentRef.setInput('disabled', true);
  await fixture.whenStable();
  fixture.debugElement.query(By.directive(Select)).triggerEventHandler('valueChange', 'email');
  await fixture.whenStable();
  expect(fixture.componentInstance.rules()).toEqual([existing]);
});
