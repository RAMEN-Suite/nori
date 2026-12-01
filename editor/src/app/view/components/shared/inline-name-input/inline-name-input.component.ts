import {
  ChangeDetectionStrategy,
  Component,
  input,
  model,
  output,
  type InputSignal,
  type ModelSignal,
  type OutputEmitterRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Input } from '@sushi-kit/angular';
import { AutoselectDirective } from '../../../../directives/autoselect.directive';

/** Text field for inline renaming that submits on Enter and cancels on Escape. */
@Component({
  selector: 'nori-inline-name-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Input, AutoselectDirective],
  host: { class: 'contents' },
  templateUrl: './inline-name-input.component.html',
})
export class InlineNameInputComponent {
  private static nextId: number = 0;
  protected readonly errorId: string = `inline-name-error-${InlineNameInputComponent.nextId++}`;
  public readonly error: InputSignal<string | null> = input<string | null>(null);
  public readonly fieldClass: InputSignal<string> = input('');
  public readonly name: InputSignal<string | null> = input<string | null>(null);
  public readonly label: InputSignal<string> = input.required<string>();
  public readonly maxLength: InputSignal<number | null> = input<number | null>(null);
  public readonly readOnly: InputSignal<boolean> = input(false);
  public readonly value: ModelSignal<string> = model.required<string>();
  public readonly submitted: OutputEmitterRef<void> = output();
  public readonly focusLeft: OutputEmitterRef<void> = output();
  public readonly cancelled: OutputEmitterRef<void> = output();
}
