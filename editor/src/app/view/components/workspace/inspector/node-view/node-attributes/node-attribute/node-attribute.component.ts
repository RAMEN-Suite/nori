import { ChangeDetectionStrategy, Component, inject, input, type InputSignal } from '@angular/core';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideRepeat2, LucideRepeat1, LucideKeyRound, LucideListOrdered, LucideLockKeyhole } from '@lucide/angular';
import { type Attribute, type Bounds } from '@ramen-suite/core/model';
import { Badge } from '@sushi-kit/angular';

import { IconTooltipDirective, TooltipDirective } from '../../../../../../../directives/tooltip.directive';
import { WorkspaceService } from '../../../../../../../services/workspace/workspace.service';

type PropertyCountLabel = 'none' | 'exact' | 'atLeast' | 'atMost' | 'range';

const PROPERTY_COUNT_LABELS: Readonly<Record<PropertyCountLabel, string>> = {
  none: 'editor.propertyCount.none',
  exact: 'editor.propertyCount.exact',
  atLeast: 'editor.propertyCount.atLeast',
  atMost: 'editor.propertyCount.atMost',
  range: 'editor.propertyCount.range',
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-node-attribute',
  imports: [
    TranslocoDirective,
    IconTooltipDirective,
    TooltipDirective,
    Badge,
    LucideRepeat2,
    LucideRepeat1,
    LucideListOrdered,
    LucideKeyRound,
    LucideLockKeyhole,
  ],
  templateUrl: './node-attribute.component.html',
  styleUrl: './node-attribute.component.scss',
})
export class NodeAttributeComponent {
  private readonly translations: TranslocoService = inject(TranslocoService);
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);

  public readonly focusable: InputSignal<boolean> = input(true);
  public readonly modelLevelIndex: InputSignal<number> = input(0);
  public readonly attribute: InputSignal<Attribute | undefined> = input();

  protected isMultiValue(bounds: Bounds): boolean {
    return bounds.upperBound === -1 || bounds.upperBound > 1;
  }

  protected formatBounds(bounds: Bounds): string {
    const { lowerBound: minimum, upperBound: maximum }: Bounds = bounds;

    if (maximum === 1) return '';

    if (minimum === maximum) return ` [${maximum}]`;

    if (maximum === -1) return minimum <= 1 ? ' []' : ` [≥ ${minimum}]`;

    if (minimum <= 1) return ` [≤ ${maximum}]`;

    return ` [${minimum}–${maximum}]`;
  }

  protected formatAttributeCount(bounds: Bounds): string | null {
    const { lowerBound: minimum, upperBound: maximum }: Bounds = bounds;
    const translate: (key: PropertyCountLabel, params?: Record<string, number>) => string = (
      key: PropertyCountLabel,
      params: Record<string, number> | undefined = {},
    ): string => this.translations.translate(PROPERTY_COUNT_LABELS[key], params);

    if (maximum === 0) return translate('none');

    if (maximum === 1 || (maximum === -1 && minimum <= 1)) return null;

    if (minimum === maximum) return translate('exact', { count: minimum });

    if (maximum === -1) return translate('atLeast', { count: minimum });

    if (minimum <= 1) return translate('atMost', { count: maximum });

    return translate('range', { minimum, maximum });
  }
}
