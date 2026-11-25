import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  type InputSignal,
  type ModelSignal,
  type Signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideFingerprintPattern } from '@lucide/angular';
import { FormatEvaluator, ModelFactory, type Constraint } from '@ramen-suite/core/model';
import { Card, List, ListItemTemplate, Select, type SelectOption } from '@sushi-kit/angular';
import { SettingsHeadingDirective } from '../settings-layout/settings-heading.directive';

const formats: readonly string[] = ['email', 'uri', 'uuid', 'date', 'date-time'];
const evaluator: FormatEvaluator = new FormatEvaluator();

/** RAMEN evaluates format constraints separately from JSON Schema annotations. */
@Component({
  selector: 'nori-format-rules',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoDirective, LucideFingerprintPattern, SettingsHeadingDirective, Card, List, ListItemTemplate, Select],
  host: { class: 'block min-w-0' },
  styleUrl: './format-rules.component.scss',
  template: `
    <section *transloco="let t" class="flex min-w-0 flex-col gap-3">
      <h3 noriSettingsHeading>
        <svg lucideFingerprintPattern class="size-4 opacity-60" aria-hidden="true"></svg>{{ t('editor.dataTypes.formatRules') }}
      </h3>
      <sui-card size="xs" variant="border">
        <sui-list
          size="xs"
          [items]="entries()"
          [dividers]="false"
          [rowHover]="false"
          [ariaLabel]="t('editor.dataTypes.formatRules')"
        >
          <ng-template [suiListItem]="entries()" let-rule>
            <div class="format-rule-row col-span-full">
              <span class="property-option-text">
                <span class="property-option-label min-w-0 truncate">{{ t('editor.dataTypes.format') }}</span>
                <span class="property-hint" [id]="'data-type-format-hint-' + (rule?.id ?? 'new')">{{
                  t('editor.dataTypes.formatHint')
                }}</span>
              </span>
              <sui-select
                class="min-w-0"
                [fluid]="true"
                size="sm"
                [ariaLabel]="t('editor.dataTypes.format')"
                [ariaDescribedby]="'data-type-format-hint-' + (rule?.id ?? 'new')"
                [options]="options()"
                [value]="value(rule)"
                [disabled]="disabled()"
                (valueChange)="change(rule, $event)"
              />
            </div>
          </ng-template>
        </sui-list>
      </sui-card>
    </section>
  `,
})
export class FormatRulesComponent {
  private readonly translations: TranslocoService = inject(TranslocoService);
  public readonly rules: ModelSignal<readonly Constraint[]> = model<readonly Constraint[]>([]);
  public readonly disabled: InputSignal<boolean> = input(false);
  protected readonly entries: Signal<readonly (Constraint | null)[]> = computed((): readonly (Constraint | null)[] => {
    const entries: Constraint[] = this.rules().filter((rule: Constraint): boolean => rule.language === 'format');
    return entries.length ? entries : [null];
  });
  protected readonly options: Signal<readonly SelectOption[]> = computed((): readonly SelectOption[] => [
    { label: this.translations.translate('editor.dataTypes.noFormat'), value: '' },
    ...formats.map((format: string): SelectOption => ({
      label: this.translations.translate('editor.dataTypes.formats.' + format),
      value: format,
    })),
  ]);

  protected value(rule: Constraint | null): string {
    return typeof rule?.expression === 'string' ? rule.expression : '';
  }

  protected change(rule: Constraint | null, value: unknown): void {
    if (this.disabled() || typeof value !== 'string' || (value && evaluator.validateExpression(value))) return;
    if (!value) {
      this.rules.update((rules: readonly Constraint[]): readonly Constraint[] =>
        rules.filter((entry: Constraint): boolean => entry.id !== rule?.id),
      );
      return;
    }
    const next: Constraint = {
      ...rule,
      id: rule?.id ?? ModelFactory.createIdentifier(),
      name: rule?.name ?? this.translations.translate('editor.dataTypes.format'),
      language: 'format',
      expression: value,
    };
    this.rules.update((rules: readonly Constraint[]): readonly Constraint[] =>
      rule ? rules.map((entry: Constraint): Constraint => (entry.id === rule.id ? next : entry)) : [...rules, next],
    );
  }
}
