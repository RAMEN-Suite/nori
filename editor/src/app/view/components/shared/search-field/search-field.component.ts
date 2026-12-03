import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  input,
  model,
  type InputSignal,
  type InputSignalWithTransform,
  type ModelSignal,
} from '@angular/core';

import { LucideSearch } from '@lucide/angular';
import { InputSurface, InputSurfaceControl } from '@sushi-kit/angular';

/** Search field with a trailing search icon; Escape clears a non-empty query before closing anything else. */
@Component({
  selector: 'nori-search-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InputSurface, InputSurfaceControl, LucideSearch],
  host: { class: 'block' },
  template: `
    <div suiInputSurface size="sm" fluid>
      <input
        suiInputSurfaceControl
        type="search"
        autocomplete="off"
        spellcheck="false"
        [attr.aria-label]="label()"
        [placeholder]="placeholder() || label()"
        [value]="value()"
        [disabled]="disabled()"
        (input)="update($event)"
        (keydown.escape)="clear($event)"
      />
      <svg lucideSearch class="size-4 shrink-0 opacity-60" aria-hidden="true"></svg>
    </div>
  `,
})
export class SearchFieldComponent {
  public readonly label: InputSignal<string> = input.required<string>();
  public readonly placeholder: InputSignal<string> = input('');
  public readonly disabled: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
  public readonly value: ModelSignal<string> = model('');

  protected update(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.value.set(event.target.value);
  }

  protected clear(event: Event): void {
    if (!this.value()) return;

    event.preventDefault();
    event.stopPropagation();
    this.value.set('');
  }
}
