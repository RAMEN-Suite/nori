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
  template: `
    <section *transloco="let t" class="flex min-w-0 flex-col gap-3">
      @if (sectionHeading()) {
        <h3 noriSettingsHeading>
          <svg lucideBraces class="size-4 opacity-60" aria-hidden="true"></svg>{{ t('editor.dataTypes.jsonSchema') }}
        </h3>
      } @else {
        <label class="nori-field-label" for="data-type-schema-0">{{ t('editor.dataTypes.jsonSchema') }}</label>
      }
      @for (draft of drafts(); track $index; let index = $index) {
        <div class="nori-field-region nori-field-block flex min-w-0 flex-col gap-2" [class.has-field-error]="!!error(draft.text)">
          @if (drafts().length > 1) {
            <label class="nori-field-label" [for]="'data-type-schema-' + index">{{ draft.rule?.name }}</label>
          }
          <textarea
            suiTextarea
            fluid
            size="sm"
            rows="7"
            class="font-mono text-xs"
            spellcheck="false"
            autocapitalize="off"
            autocomplete="off"
            [id]="'data-type-schema-' + index"
            [attr.aria-label]="t('editor.dataTypes.jsonSchema')"
            [attr.aria-describedby]="'data-type-schema-hint' + (error(draft.text) ? ' data-type-schema-error-' + index : '')"
            [disabled]="disabled()"
            [invalid]="!!error(draft.text)"
            [touched]="!!error(draft.text)"
            [attr.aria-invalid]="error(draft.text) ? 'true' : null"
            [ngModelOptions]="{ standalone: true }"
            [ngModel]="disabled() ? draft.text || '{}' : draft.text"
            (ngModelChange)="update(index, $event)"
            (blur)="commit()"
            [placeholder]="placeholder()"
          ></textarea>
          @if (error(draft.text); as reason) {
            <p class="nori-field-error" role="alert" [id]="'data-type-schema-error-' + index">{{ reason }}</p>
          }
        </div>
      }
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <p id="data-type-schema-hint" class="text-base-content/65">{{ t('editor.dataTypes.schemaHint') }}</p>
        <a
          noriExternalLink="https://json-schema.org/learn/getting-started-step-by-step"
          class="text-base-content/65 hover:text-base-content underline underline-offset-2"
          >{{ t('editor.dataTypes.schemaExamples') }}</a
        >
      </div>
    </section>
  `,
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
    computation: (source: SchemaSource, previous): readonly SchemaDraft[] => {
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
      const value: unknown = JSON.parse(text);
      if (!value || typeof value !== 'object' || Array.isArray(value))
        return this.translations.translate('editor.dataTypes.schemaObject');
      const reason: string | undefined = evaluator.validateExpression(value as Record<string, unknown>);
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
      .map((draft: SchemaDraft): Constraint => ({
        ...draft.rule,
        id: draft.rule?.id ?? ModelFactory.createIdentifier(),
        name: draft.rule?.name ?? this.translations.translate('editor.dataTypes.jsonSchema'),
        language: 'json-schema',
        expression: JSON.parse(draft.text) as Record<string, unknown>,
      }));
    let index: number = 0;
    this.drafts.update((drafts: readonly SchemaDraft[]): readonly SchemaDraft[] =>
      drafts.map((draft: SchemaDraft): SchemaDraft =>
        draft.text.trim() ? { ...draft, rule: schemas[index++] } : { text: draft.text },
      ),
    );
    const next: Constraint[] = [...retained, ...schemas];
    if (JSON.stringify(next) !== JSON.stringify(this.rules())) this.rules.set(next);
  }
}
