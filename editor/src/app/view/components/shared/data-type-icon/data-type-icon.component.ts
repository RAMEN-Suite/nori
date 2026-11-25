import { ChangeDetectionStrategy, Component, input, type InputSignal } from '@angular/core';
import { LucideBraces, LucideCaseSensitive, LucideHash, LucidePi, LucideToggleLeft } from '@lucide/angular';
import { type BuiltinType } from '@ramen-suite/core/model';

/** Derived data types reuse the icon of their built-in representation. */
@Component({
  selector: 'nori-data-type-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideBraces, LucideCaseSensitive, LucideHash, LucidePi, LucideToggleLeft],
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `
    @switch (baseType()) {
      @case ('String') {
        <svg lucideCaseSensitive class="size-3.5"></svg>
      }
      @case ('Boolean') {
        <svg lucideToggleLeft class="size-3.5"></svg>
      }
      @case ('Integer') {
        <svg lucideHash class="size-3.5"></svg>
      }
      @case ('Float') {
        <svg lucidePi class="size-3.5"></svg>
      }
      @case ('Object') {
        <svg lucideBraces class="size-3.5"></svg>
      }
    }
  `,
})
export class DataTypeIconComponent {
  public readonly baseType: InputSignal<BuiltinType> = input.required<BuiltinType>();
}
