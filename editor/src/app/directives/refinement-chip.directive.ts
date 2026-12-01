import { Directive, input, type InputSignal } from '@angular/core';

/**
 * Turns a button into a rounded chip that links to another node, tinted with that node's colour.
 * Styles live in `styles/customs.css` (`.nori-refinement-chip`); project the name into a `.truncate` span.
 */
@Directive({
  selector: 'button[noriRefinementChip]',
  host: {
    type: 'button',
    class: 'nori-refinement-chip',
    '[style.--refinement-colour]': 'noriRefinementChip()',
  },
})
export class RefinementChipDirective {
  /** CSS colour of the linked node. */
  public readonly noriRefinementChip: InputSignal<string> = input.required<string>();
}
