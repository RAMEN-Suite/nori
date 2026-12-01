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
import { SettingsHeadingDirective } from '../settings-layout/settings-heading.directive';
import { descriptionLength } from '../../../../utils/descriptions';

/** Description textarea with Nori's label, hint and validation styling. */
@Component({
  selector: 'nori-description-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsHeadingDirective, FormsModule, TranslocoDirective, Textarea, LucideTextAlignStart],
  host: { class: 'block min-w-0' },
  templateUrl: './description-field.component.html',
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
