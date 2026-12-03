import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject } from '@angular/core';

import { TranslocoDirective } from '@jsverse/transloco';

import { LogoMaskDirective } from '../../../../directives/logo-mask.directive';

@Component({
  selector: 'nori-viewport-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LogoMaskDirective, TranslocoDirective],
  templateUrl: './viewport-notice.component.html',
  styleUrl: './viewport-notice.component.scss',
  host: { role: 'main', tabindex: '-1', 'aria-labelledby': 'viewport-notice-title' },
})
export class ViewportNoticeComponent {
  private readonly element: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);

  public constructor() {
    afterNextRender((): void => this.element.nativeElement.focus({ preventScroll: true }));
  }
}
