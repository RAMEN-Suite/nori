import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  output,
  type InputSignal,
  type OutputEmitterRef,
  type ModelSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideBraces } from '@lucide/angular';
import { JsonSchemaEvaluator, ModelFactory, type BuiltinType, type Constraint } from '@ramen-suite/core/model';
import { Textarea } from '@sushi-kit/angular';

import { ExternalLinkDirective } from '../../../../directives/external-link.directive';
import { isValueRule } from '../../../../utils/value-rules';
import { SettingsHeadingDirective } from '../settings-layout/settings-heading.directive';

interface SchemaSource {
  readonly context: string;
  readonly schemas: readonly Constraint[];
}

interface SchemaDraft {
  readonly rule?: Constraint;
  readonly text: string;
}
const evaluator: JsonSchemaEvaluator = new JsonSchemaEvaluator();

/** JSON Schema is stored as a native RAMEN constraint, alongside guided value rules. */
@Component({
  selector: 'nori-json-schema-rules',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslocoDirective, LucideBraces, Textarea, SettingsHeadingDirective, ExternalLinkDirective],
  host: { class: 'block min-w-0' },
  templateUrl: './json-schema-rules.component.html',
})
export class JsonSchemaRulesComponent {
  private readonly translations: TranslocoService = inject(TranslocoService);
  public readonly rules: ModelSignal<readonly Constraint[]> = model<readonly Constraint[]>([]);
  public readonly autoCommit: InputSignal<boolean> = input(false);
  public readonly validityChange: OutputEmitterRef<boolean> = output<boolean>();
  public readonly context: InputSignal<string> = input('');
  public readonly sectionHeading: InputSignal<boolean> = input(true);
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly baseType: InputSignal<BuiltinType> = input<BuiltinType>('String');
  protected readonly placeholder: Signal<string> = computed((): string => {
    if (this.disabled()) return '';

    const examples: Readonly<Record<BuiltinType, Record<string, unknown>>> = {
      String: { minLength: 1, maxLength: 100 },
      Integer: { minimum: 0, multipleOf: 5 },
      Float: { minimum: 0, maximum: 100 },
      Boolean: { const: true },
      Object: { required: ['label'] },
    };

    return JSON.stringify(examples[this.baseType()], null, 2);
  });
  protected readonly drafts: WritableSignal<readonly SchemaDraft[]> = linkedSignal({
    source: (): SchemaSource => ({
      context: this.context(),
      schemas: this.rules().filter((rule: Constraint): boolean => rule.language === 'json-schema' && !isValueRule(rule)),
    }),
    computation: (
      source: SchemaSource,
      previous: { source: NoInfer<SchemaSource>; value: NoInfer<readonly SchemaDraft[]> } | undefined,
    ): readonly SchemaDraft[] => {
      const committed: readonly Constraint[] =
        previous?.value.flatMap((draft: SchemaDraft): Constraint[] => (draft.rule ? [draft.rule] : [])) ?? [];

      if (
        previous?.source.context === source.context &&
        (JSON.stringify(previous.source.schemas) === JSON.stringify(source.schemas) ||
          JSON.stringify(committed) === JSON.stringify(source.schemas))
      )
        return previous.value;

      return source.schemas.length
        ? source.schemas.map((rule: Constraint): SchemaDraft => ({
            rule,
            text: typeof rule.expression === 'string' ? rule.expression : JSON.stringify(rule.expression, null, 2),
          }))
        : [{ text: '' }];
    },
  });
  public readonly isValid: Signal<boolean> = computed((): boolean =>
    this.drafts().every((draft: SchemaDraft): boolean => !this.error(draft.text)),
  );

  public constructor() {
    effect((): void => this.validityChange.emit(this.isValid()));
  }

  protected error(text: string): string | undefined {
    if (!text.trim()) return undefined;

    try {
      const value: Record<string, unknown> | null = schemaObject(text);

      if (!value) return this.translations.translate('editor.dataTypes.schemaObject');

      const reason: string | undefined = evaluator.validateExpression(value);

      return reason ? this.translations.translate('editor.dataTypes.schemaInvalid', { reason }) : undefined;
    } catch {
      return this.translations.translate('editor.dataTypes.schemaJson');
    }
  }

  protected update(index: number, text: string): void {
    if (this.disabled()) return;

    this.drafts.update((drafts: readonly SchemaDraft[]): readonly SchemaDraft[] =>
      drafts.map((draft: SchemaDraft, item: number): SchemaDraft => (item === index ? { ...draft, text } : draft)),
    );

    if (this.autoCommit()) this.commit();
  }

  public commit(): void {
    if (this.disabled() || !this.isValid()) return;

    const retained: Constraint[] = this.rules().filter(
      (rule: Constraint): boolean => rule.language !== 'json-schema' || isValueRule(rule),
    );
    const schemas: Constraint[] = this.drafts()
      .filter((draft: SchemaDraft): boolean => !!draft.text.trim())
      .map((draft: SchemaDraft): Constraint => this.schemaConstraint(draft));
    let index: number = 0;

    this.drafts.update((drafts: readonly SchemaDraft[]): readonly SchemaDraft[] =>
      drafts.map((draft: SchemaDraft): SchemaDraft =>
        draft.text.trim() ? { ...draft, rule: schemas[index++] } : { text: draft.text },
      ),
    );
    const next: Constraint[] = [...retained, ...schemas];

    if (JSON.stringify(next) !== JSON.stringify(this.rules())) this.rules.set(next);
  }

  private schemaConstraint(draft: SchemaDraft): Constraint {
    const expression: Record<string, unknown> | null = schemaObject(draft.text);

    if (!expression) throw new Error(this.translations.translate('editor.dataTypes.schemaObject'));

    return {
      ...draft.rule,
      id: draft.rule?.id ?? ModelFactory.createIdentifier(),
      name: draft.rule?.name ?? this.translations.translate('editor.dataTypes.jsonSchema'),
      language: 'json-schema',
      expression,
    };
  }
}

function schemaObject(text: string): Record<string, unknown> | null {
  const value: unknown = JSON.parse(text);

  return isSchemaObject(value) ? value : null;
}

function isSchemaObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
