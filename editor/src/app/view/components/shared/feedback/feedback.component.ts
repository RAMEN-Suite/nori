import { ChangeDetectionStrategy, Component, computed, input, type InputSignal, type Signal } from '@angular/core';

import {
  LucideCircleCheck,
  LucideCircleX,
  LucideDynamicIcon,
  LucideInfo,
  LucideTriangleExclamationPoint,
  type LucideIconData,
} from '@lucide/angular';

import { type FeedbackKind, type FeedbackSeverity } from '../../../../models/feedback';

/** Shared feedback presentation; consumers own placement, lifetime and actions. */
@Component({
  selector: 'nori-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideDynamicIcon],
  templateUrl: './feedback.component.html',
  styleUrl: './feedback.component.scss',
})
export class FeedbackComponent {
  public readonly kind: InputSignal<FeedbackKind> = input.required();
  public readonly severity: InputSignal<FeedbackSeverity> = input<FeedbackSeverity>('info');
  public readonly title: InputSignal<string> = input.required();
  public readonly description: InputSignal<string> = input('');
  public readonly icon: InputSignal<LucideIconData | undefined> = input<LucideIconData>();
  private readonly statusIcons: Readonly<Record<FeedbackSeverity, LucideIconData>> = {
    error: LucideCircleX.icon,
    warning: LucideTriangleExclamationPoint.icon,
    info: LucideInfo.icon,
    success: LucideCircleCheck.icon,
  };
  protected readonly resolvedIcon: Signal<LucideIconData> = computed(
    (): LucideIconData => this.icon() ?? this.statusIcons[this.severity()],
  );
}
