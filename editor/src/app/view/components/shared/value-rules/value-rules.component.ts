import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  type InputSignal,
  type ModelSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideShieldCheck } from '@lucide/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { type BuiltinType, type Constraint } from '@ramen-suite/core/model';
import { Card, Input, InputNumber, List, ListItemTemplate, Textarea, type ListTrackBy } from '@sushi-kit/angular';
import {
  isValueRule,
  readValueRules,
  valueRulesError,
  writeValueRules,
  type ValueRules,
  type ValueRulesError,
} from '../../../../utils/value-rules';

/** Guided value constraints shared by properties and named data types. */
@Component({
  selector: 'nori-value-rules',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[hidden]': '!isSupported() && !importedCount()' },
  imports: [LucideShieldCheck, FormsModule, TranslocoDirective, Card, Input, InputNumber, List, ListItemTemplate, Textarea],
  templateUrl: './value-rules.component.html',
  styleUrl: './value-rules.component.scss',
})
export class ValueRulesComponent {
  private readonly translations: TranslocoService = inject(TranslocoService);
  public readonly baseType: InputSignal<BuiltinType> = input.required();
  public readonly rules: ModelSignal<readonly Constraint[]> = model<readonly Constraint[]>([]);
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly inputId: InputSignal<string> = input('value-rules');
  protected readonly options: Signal<readonly string[]> = computed((): readonly string[] =>
    this.baseType() === 'String' ? ['minimum', 'maximum', 'pattern', 'choices'] : ['minimum', 'maximum', 'choices'],
  );
  protected readonly trackOption: ListTrackBy<string> = (_index: number, option: string): string => option;
  protected readonly draft: WritableSignal<ValueRules> = linkedSignal({ source: this.rules, computation: readValueRules });
  protected readonly isSupported: Signal<boolean> = computed((): boolean =>
    ['String', 'Integer', 'Float'].includes(this.baseType()),
  );
  protected readonly importedCount: Signal<number> = computed(
    (): number => this.rules().filter((rule: Constraint): boolean => !isValueRule(rule)).length,
  );
  protected readonly error: Signal<ValueRulesError | null> = computed((): ValueRulesError | null =>
    valueRulesError(this.draft(), this.baseType()),
  );
  public readonly isValid: Signal<boolean> = computed((): boolean => !this.error());

  protected update(patch: Partial<ValueRules>, commit: boolean = true): void {
    if (this.disabled()) return;
    this.draft.update((draft: ValueRules): ValueRules => {
      const next: ValueRules = { ...draft, ...patch };
      return {
        ...next,
        hasRange: next.minimum !== null || next.maximum !== null,
        hasChoices: next.choices.trim().length > 0,
      };
    });
    if (commit) this.commit();
  }

  protected commit(): void {
    if (this.disabled() || !this.isValid()) return;
    const rules: readonly Constraint[] = writeValueRules(
      this.rules(),
      this.draft(),
      this.baseType(),
      this.translations.translate('editor.valueRules.title'),
    );
    if (JSON.stringify(rules) !== JSON.stringify(this.rules())) this.rules.set(rules);
  }
}
