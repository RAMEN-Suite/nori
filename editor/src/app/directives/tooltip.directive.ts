import { Directive, inject } from '@angular/core';
import { Tooltip } from '@sushi-kit/angular';

/** Sushi tooltip with Nori's input names. Use `noriIconTooltip` when the tooltip is the control's only label. */
@Directive({
  selector: '[noriTooltip]',
  hostDirectives: [
    {
      directive: Tooltip,
      inputs: ['suiTooltip: noriTooltip', 'placement', 'offset', 'disabled: noriTooltipSuspended', 'showDelay', 'hideDelay'],
    },
  ],
})
export class TooltipDirective {}

/** Tooltip for icon-only controls that also sets the accessible name from the tooltip text. */
@Directive({
  selector: '[noriIconTooltip]',
  hostDirectives: [
    {
      directive: Tooltip,
      inputs: ['suiTooltip: noriIconTooltip', 'placement', 'offset', 'disabled: noriTooltipSuspended', 'showDelay', 'hideDelay'],
    },
  ],
  host: { '[attr.aria-label]': 'tooltip.text()' },
})
export class IconTooltipDirective {
  protected readonly tooltip: Tooltip = inject(Tooltip, { self: true });
}
