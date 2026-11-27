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
  template: `
    @if (actions.current(); as action) {
      <nori-feedback
        class="action-window"
        *noriFeedbackOverlay="visible()"
        kind="action"
        [severity]="action.severity"
        [title]="action.title"
        [description]="action.description"
        [icon]="action.icon"
        [animate.enter]="appearance.isMotionEnabled() ? 'feedback-enter' : ''"
        [animate.leave]="appearance.isMotionEnabled() ? 'feedback-leave' : ''"
      >
        <button
          feedbackActions
          suiButton
          size="sm"
          severity="neutral"
          variant="outlined"
          [disabled]="actions.isPending()"
          [loading]="actions.isPending()"
          (click)="actions.run(action)"
        >
          @if (action.buttonIcon; as icon) {
            <svg [lucideIcon]="icon" class="size-4" aria-hidden="true"></svg>
          }
          {{ action.label }}
        </button>
        <button
          feedbackDismiss
          suiButton
          size="sm"
          severity="neutral"
          variant="text"
          shape="circle"
          [disabled]="actions.isPending()"
          [attr.aria-label]="'common.close' | transloco"
          (click)="actions.cancel(action)"
        >
          <svg lucideX class="size-4" aria-hidden="true"></svg>
        </button>
      </nori-feedback>
    }
  `,
  styleUrl: './action-feedback.component.scss',
})
export class ActionFeedbackComponent {
  public readonly visible: InputSignal<boolean> = input(true);
  protected readonly actions: ActionFeedbackService = inject(ActionFeedbackService);
  protected readonly appearance: ApplicationState = inject(ApplicationState);
}
