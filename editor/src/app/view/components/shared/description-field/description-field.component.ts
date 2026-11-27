import { SettingsHeadingDirective } from '../settings-layout/settings-heading.directive';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  type InputSignal,
  type ModelSignal,
  type Signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideTextAlignStart } from '@lucide/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { DESCRIPTION_MAX_LENGTH } from '@ramen-suite/core/model';
import { Textarea } from '@sushi-kit/angular';
import { descriptionLength } from '../../../../utils/descriptions';

@Component({
  selector: 'nori-description-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsHeadingDirective, FormsModule, TranslocoDirective, Textarea, LucideTextAlignStart],
  host: { class: 'block min-w-0' },
  template: `
    <div
      *transloco="let t"
      class="nori-field-region nori-field-block flex min-w-0 flex-col gap-1.5 text-xs"
      [class.has-field-error]="isTooLong()"
    >
      <label [for]="inputId()" noriSettingsHeading>
        @if (showIcon()) {
          <svg lucideTextAlignStart class="size-4 opacity-60" aria-hidden="true"></svg>
        }
        <span
          >{{ t('editor.description.label') }} <span class="nori-field-optional">{{ t('create.optional') }}</span></span
        >
      </label>
      <textarea
        suiTextarea
        fluid
        size="sm"
        rows="3"
        class="text-base"
        [class.opacity-50]="disabled()"
        data-description-input
        [id]="inputId()"
        [ngModel]="value()"
        (ngModelChange)="value.set($event)"
        [ngModelOptions]="{ standalone: true }"
        [disabled]="disabled()"
        [invalid]="isTooLong()"
        [touched]="isTooLong()"
        [attr.aria-invalid]="isTooLong() ? 'true' : null"
        [attr.aria-describedby]="inputId() + '-count' + (isTooLong() ? ' ' + inputId() + '-error' : '')"
      ></textarea>
      @if (isTooLong()) {
        <span [id]="inputId() + '-error'" class="nori-field-error" role="alert">{{
          t('editor.description.tooLong', { maximum: limit })
        }}</span>
      }
      <div class="flex items-start justify-between gap-3 font-normal" [class.opacity-50]="disabled()">
        <span
          [id]="inputId() + '-count'"
          class="text-base-content/50 ml-auto shrink-0 tabular-nums"
          [class.text-error]="isTooLong()"
          >{{ length() }} / {{ limit }}</span
        >
      </div>
    </div>
  `,
})
export class DescriptionFieldComponent {
  public readonly inputId: InputSignal<string> = input.required();
  public readonly value: ModelSignal<string> = model('');
  public readonly showIcon: InputSignal<boolean> = input(true);
  public readonly disabled: InputSignal<boolean> = input(false);
  protected readonly limit: number = DESCRIPTION_MAX_LENGTH;
  protected readonly length: Signal<number> = computed(() => descriptionLength(this.value()));
  protected readonly isTooLong: Signal<boolean> = computed(() => this.length() > this.limit);
}
