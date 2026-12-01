import { ChangeDetectionStrategy, Component, inject, input, type InputSignal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LucideDynamicIcon, LucideX } from '@lucide/angular';
import { Button } from '@sushi-kit/angular';
import { FeedbackOverlayDirective } from '../../../../directives/feedback-overlay.directive';
import { FeedbackComponent } from '../../shared/feedback/feedback.component';
import { ActionFeedbackService } from '../../../../services/interaction/action-feedback.service';
import { ApplicationState } from '../../../../states/application.state';

/** The only action outlet in the active view; status and action never share state or timers. */
@Component({
  selector: 'nori-action-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  imports: [FeedbackOverlayDirective, FeedbackComponent, TranslocoPipe, Button, LucideDynamicIcon, LucideX],
  templateUrl: './action-feedback.component.html',
  styleUrl: './action-feedback.component.scss',
})
export class ActionFeedbackComponent {
  public readonly visible: InputSignal<boolean> = input(true);
  protected readonly actions: ActionFeedbackService = inject(ActionFeedbackService);
  protected readonly appearance: ApplicationState = inject(ApplicationState);
}
