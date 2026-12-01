import { Directive } from '@angular/core';

@Directive({
  selector: '[noriSettingsHeading]',
  host: {
    class: 'nori-field-label flex items-center gap-2',
    style: 'line-height: var(--text-sm--line-height)',
  },
})
export class SettingsHeadingDirective {}
