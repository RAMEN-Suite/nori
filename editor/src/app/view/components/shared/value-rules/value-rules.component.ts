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

import { LucideShieldCheck } from '@lucide/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { type BuiltinType, type Constraint } from '@ramen-suite/core/model';
import { Card, Input, InputNumber, List, ListItemTemplate, Textarea, type ListTrackBy } from '@sushi-kit/angular';

import { SettingsHeadingDirective } from '../settings-layout/settings-heading.directive';
import {
  readValueRules,
  choiceValues,
  valueRulesError,
  writeValueRules,
  type ValueRules,
  type ValueRulesError,
} from '../../../../utils/value-rules';

const MIN_CHOICE_ROWS: number = 3;
const MAX_CHOICE_ROWS: number = 12;

/** Guided value constraints shared by properties and named data types. */
@Component({
  selector: 'nori-value-rules',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[hidden]': '!isSupported()' },
  imports: [
    SettingsHeadingDirective,
    LucideShieldCheck,
    FormsModule,
    TranslocoDirective,
    Card,
    Input,
    InputNumber,
    List,
    ListItemTemplate,
    Textarea,
  ],
  templateUrl: './value-rules.component.html',
  styleUrl: './value-rules.component.scss',
})
export class ValueRulesComponent {
  private readonly translations: TranslocoService = inject(TranslocoService);
  public readonly autoCommit: InputSignal<boolean> = input(false);
  public readonly context: InputSignal<string> = input('');
  public readonly validityChange: OutputEmitterRef<boolean> = output<boolean>();
  public readonly baseType: InputSignal<BuiltinType> = input.required();
  public readonly rules: ModelSignal<readonly Constraint[]> = model<readonly Constraint[]>([]);
  public readonly allowChoices: InputSignal<boolean> = input(true);
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly inputId: InputSignal<string> = input('value-rules');
  protected readonly options: Signal<readonly string[]> = computed((): readonly string[] => [
    'minimum',
    'maximum',
    ...(this.baseType() === 'String' ? ['pattern'] : []),
    ...(this.allowChoices() ? ['choices'] : []),
  ]);
  protected readonly draft: WritableSignal<ValueRules> = linkedSignal({
    source: (): { rules: readonly Constraint[]; context: string; baseType: BuiltinType } => ({
      rules: this.rules(),
      context: this.context(),
      baseType: this.baseType(),
    }),
    computation: (
      source: NoInfer<{ rules: readonly Constraint[]; context: string; baseType: BuiltinType }>,
      previous:
        | {
            source: NoInfer<{ rules: readonly Constraint[]; context: string; baseType: BuiltinType }>;
            value: NoInfer<ValueRules>;
          }
        | undefined,
    ): ValueRules => {
      const read: ValueRules = readValueRules(source.rules);
      const next: ValueRules = this.allowChoices() ? read : { ...read, hasChoices: false, choices: '' };

      if (
        this.autoCommit() &&
        previous?.source.context === source.context &&
        previous.source.baseType === source.baseType &&
        this.sameValues(previous.value, next, source.baseType)
      )
        return previous.value;

      return next;
    },
  });
  protected readonly isSupported: Signal<boolean> = computed((): boolean =>
    ['String', 'Integer', 'Float'].includes(this.baseType()),
  );
  protected readonly error: Signal<ValueRulesError | null> = computed((): ValueRulesError | null =>
    valueRulesError(this.draft(), this.baseType()),
  );
  public readonly isValid: Signal<boolean> = computed((): boolean => !this.error());
  protected readonly choiceRows: Signal<number> = computed((): number =>
    Math.min(Math.max(this.draft().choices.split('\n').length, MIN_CHOICE_ROWS), MAX_CHOICE_ROWS),
  );
  protected readonly trackOption: ListTrackBy<string> = (_index: number, option: string): string => option;

  public constructor() {
    effect((): void => this.validityChange.emit(this.isValid()));
  }

  private sameValues(a: ValueRules, b: ValueRules, type: BuiltinType): boolean {
    return (
      a.hasRange === b.hasRange &&
      a.minimum === b.minimum &&
      a.maximum === b.maximum &&
      a.hasChoices === b.hasChoices &&
      a.pattern === b.pattern &&
      JSON.stringify(choiceValues(a, type)) === JSON.stringify(choiceValues(b, type))
    );
  }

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

    if (commit || this.autoCommit()) this.commit();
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
