import { Directive } from '@angular/core';

/** Align text and decorative icons consistently on headings, legends and labels. */
@Directive({
  selector: '[noriSettingsHeading]',
  host: {
    class: 'nori-field-label flex items-center gap-2',
    style: 'line-height: var(--text-sm--line-height)',
  },
})
export class SettingsHeadingDirective {}
