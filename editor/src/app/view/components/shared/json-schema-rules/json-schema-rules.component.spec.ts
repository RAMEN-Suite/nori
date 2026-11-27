import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { type Constraint, JsonSchemaEvaluator, DiagnosticPath } from '@ramen-suite/core/model';
import { beforeEach, expect, it } from 'vitest';
import en from '../../../../i18n/en.json';
import { TranslationLoader } from '../../../../i18n/translation-loader';
import { JsonSchemaRulesComponent } from './json-schema-rules.component';

beforeEach((): void => {
  TestBed.configureTestingModule({
    providers: [provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader })],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
});

async function enter(fixture: ComponentFixture<JsonSchemaRulesComponent>, text: string): Promise<void> {
  const field: HTMLTextAreaElement | null = (fixture.nativeElement as HTMLElement).querySelector('textarea');
  if (!field) throw new Error('Schema field missing');
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await fixture.whenStable();
  field.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();
}

it('stores a native schema constraint while preserving guided and format rules', async (): Promise<void> => {
  const fixture: ComponentFixture<JsonSchemaRulesComponent> = TestBed.createComponent(JsonSchemaRulesComponent);
  const retained: Constraint[] = [
    { id: 'guided', name: 'Length', language: 'json-schema', expression: { minLength: 2 }, ext: { noriValueRules: 1 } },
    { id: 'format', name: 'URI', language: 'format', expression: 'uri' },
  ];
  fixture.componentRef.setInput('rules', retained);
  await fixture.whenStable();
  await enter(fixture, '{"type":"object","required":["title"],"properties":{"title":{"type":"string"}}}');
  const rules: readonly Constraint[] = fixture.componentInstance.rules();
  expect(rules.slice(0, 2)).toEqual(retained);
  const schema: Constraint | undefined = rules[2];
  if (!schema) throw new Error('Schema was not stored');
  expect(
    new JsonSchemaEvaluator().evaluate(schema, {
      modelId: 'm',
      ownerId: 't',
      target: 'dataType',
      value: {},
      path: DiagnosticPath.root(),
    }),
  ).not.toHaveLength(0);
  expect(
    new JsonSchemaEvaluator().evaluate(schema, {
      modelId: 'm',
      ownerId: 't',
      target: 'dataType',
      value: { title: 'Letter' },
      path: DiagnosticPath.root(),
    }),
  ).toHaveLength(0);
});

it('rejects malformed JSON, non-object schemas and unsupported schema drafts without changing saved rules', async (): Promise<void> => {
  const fixture: ComponentFixture<JsonSchemaRulesComponent> = TestBed.createComponent(JsonSchemaRulesComponent);
  await fixture.whenStable();
  for (const text of ['{', '[]', '{"$schema":"http://json-schema.org/draft-07/schema#"}', '{"type":"unknown"}']) {
    await enter(fixture, text);
    expect(fixture.componentInstance.isValid()).toBe(false);
    expect(fixture.componentInstance.rules()).toEqual([]);
    const host: HTMLElement = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.nori-field-region.has-field-error textarea[aria-invalid=true]')).not.toBeNull();
    expect(host.querySelector('.nori-field-region .nori-field-error[role=alert]')).not.toBeNull();
  }
});

it('preserves schema identity and metadata when editing and removes it when cleared', async (): Promise<void> => {
  const fixture: ComponentFixture<JsonSchemaRulesComponent> = TestBed.createComponent(JsonSchemaRulesComponent);
  const schema: Constraint = {
    id: 'custom',
    name: 'Editorial schema',
    language: 'json-schema',
    expression: { minimum: 0 },
    severity: 'warn',
    message: 'Out of range',
    ext: { origin: 'import' },
  };
  fixture.componentRef.setInput('rules', [schema]);
  await fixture.whenStable();
  await enter(fixture, '{"minimum":2}');
  expect(fixture.componentInstance.rules()[0]).toEqual({ ...schema, expression: { minimum: 2 } });
  await enter(fixture, '');
  expect(fixture.componentInstance.rules()).toEqual([]);
});

it('keeps an unfinished schema when guided rules change, and resets it when selecting another type', async (): Promise<void> => {
  const fixture: ComponentFixture<JsonSchemaRulesComponent> = TestBed.createComponent(JsonSchemaRulesComponent);
  fixture.componentRef.setInput('context', 'first-type');
  await fixture.whenStable();
  await enter(fixture, '{');
  fixture.componentRef.setInput('rules', [
    { id: 'guided', name: 'Length', language: 'json-schema', expression: { minLength: 1 }, ext: { noriValueRules: 1 } },
  ]);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  expect(host.querySelector('textarea')?.value).toBe('{');
  expect(fixture.componentInstance.isValid()).toBe(false);
  fixture.componentRef.setInput('context', 'second-type');
  await fixture.whenStable();
  expect(host.querySelector('textarea')?.value).toBe('');
  expect(fixture.componentInstance.isValid()).toBe(true);
});
